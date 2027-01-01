//! A job survives its creator while a member runs. No kill-on-close and no
//! PID file to trust. Only the original listener may be stopped, never its job.
use super::{candidate, Result};
use std::{
    ffi::OsString,
    net::SocketAddrV4,
    os::windows::{ffi::OsStringExt, io::AsRawHandle},
    path::PathBuf,
    process::Child,
};
use windows::{
    core::{Owned, HSTRING, PWSTR},
    Win32::{
        Foundation::{
            DuplicateHandle, GetLastError, DUPLICATE_HANDLE_OPTIONS, ERROR_ALREADY_EXISTS,
            ERROR_INSUFFICIENT_BUFFER, FILETIME, HANDLE, WAIT_OBJECT_0,
        },
        NetworkManagement::IpHelper::{
            GetExtendedTcpTable, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
        },
        Networking::WinSock::AF_INET,
        System::{
            JobObjects::{
                AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob, OpenJobObjectW,
            },
            SystemServices::JOB_OBJECT_QUERY,
            Threading::{
                GetCurrentProcess, GetProcessTimes, OpenProcess, QueryFullProcessImageNameW,
                TerminateProcess, WaitForSingleObject, PROCESS_NAME_WIN32,
                PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
            },
        },
    },
};

const FAILED: &str = "Windows could not verify Atrium ownership of Ollama.";

fn name(process: HANDLE, pid: u32) -> Option<HSTRING> {
    let mut created = FILETIME::default();
    let mut exit = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    // SAFETY: The caller holds a live handle and all four outputs are distinct.
    unsafe { GetProcessTimes(process, &mut created, &mut exit, &mut kernel, &mut user) }.ok()?;
    Some(HSTRING::from(format!(
        r"Local\Atrium.Ollama.{pid}.{}.{}",
        created.dwHighDateTime, created.dwLowDateTime
    )))
}

pub(super) fn mark(child: &Child) -> Result<()> {
    let process = HANDLE(child.as_raw_handle());
    let key = name(process, child.id()).ok_or(FAILED)?;
    // SAFETY: Child lends its open handle. The new job handle is owned here.
    unsafe {
        let job = Owned::new(CreateJobObjectW(None, &key).map_err(|_| FAILED)?);
        if GetLastError() == ERROR_ALREADY_EXISTS {
            return Err(FAILED.into());
        }
        AssignProcessToJobObject(*job, process).map_err(|_| FAILED)?;
        // Windows drops the name when the final handle closes. Keep one
        // query-only reference in the child until Windows cleans up its handles.
        let mut child_reference = HANDLE::default();
        DuplicateHandle(
            GetCurrentProcess(),
            *job,
            process,
            &mut child_reference,
            JOB_OBJECT_QUERY,
            false,
            DUPLICATE_HANDLE_OPTIONS(0),
        )
        .map_err(|_| FAILED.into())
    }
}

fn listener(addr: &str) -> Option<u32> {
    let socket: SocketAddrV4 = addr.parse().ok()?;
    if !socket.ip().is_loopback() {
        return None;
    }
    // IPv4 MIB_TCPTABLE_OWNER_PID contains a DWORD count followed by
    // DWORD-aligned rows. Retry a growing table, failing closed on ambiguity.
    let mut words = vec![0u32; 1024];
    for _ in 0..3 {
        let mut bytes = u32::try_from(std::mem::size_of_val(words.as_slice())).ok()?;
        // SAFETY: The writable aligned allocation spans exactly 'bytes'.
        let status = unsafe {
            GetExtendedTcpTable(
                Some(words.as_mut_ptr().cast()),
                &mut bytes,
                false,
                AF_INET.0.into(),
                TCP_TABLE_OWNER_PID_LISTENER,
                0,
            )
        };
        if status == ERROR_INSUFFICIENT_BUFFER.0 {
            words.resize(bytes.div_ceil(4) as usize, 0);
            continue;
        }
        if status != 0 {
            return None;
        }
        let count = words[0] as usize;
        let rows = &words[1..];
        if count > std::mem::size_of_val(rows) / size_of::<MIB_TCPROW_OWNER_PID>() {
            return None;
        }
        // SAFETY: repr(C) rows consist only of u32s. The count was bounded
        // against the initialized allocation and the table is now immutable.
        let table = unsafe {
            std::slice::from_raw_parts(rows.as_ptr().cast::<MIB_TCPROW_OWNER_PID>(), count)
        };
        let mut matching = table.iter().filter(|row| {
            row.dwLocalAddr.to_ne_bytes() == socket.ip().octets()
                && u16::from_be(row.dwLocalPort as u16) == socket.port()
        });
        let pid = matching.next()?.dwOwningPid;
        return matching.next().is_none().then_some(pid);
    }
    None
}

pub(super) struct Server {
    process: Owned<HANDLE>,
    pid: u32,
}

pub(super) fn owned(addr: &str) -> Option<Server> {
    let pid = listener(addr)?;
    let rights = PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE | PROCESS_SYNCHRONIZE;
    let mut path = vec![0u16; 32768];
    let mut len = path.len() as u32;
    // SAFETY: Both new handles get one owner. The path buffer is writable
    // for len UTF-16 units. All queries refer to the same pinned process.
    unsafe {
        let process = Owned::new(OpenProcess(rights, false, pid).ok()?);
        let key = name(*process, pid)?;
        let job = Owned::new(OpenJobObjectW(JOB_OBJECT_QUERY, false, &key).ok()?);
        let mut member = Default::default();
        IsProcessInJob(*process, Some(*job), &mut member).ok()?;
        if !member.as_bool() {
            return None;
        }
        QueryFullProcessImageNameW(
            *process,
            PROCESS_NAME_WIN32,
            PWSTR(path.as_mut_ptr()),
            &mut len,
        )
        .ok()?;
        let image = PathBuf::from(OsString::from_wide(&path[..len as usize]));
        if image != candidate()? || listener(addr)? != pid {
            return None;
        }
        Some(Server { process, pid })
    }
}

impl Server {
    pub(super) fn terminate(self, addr: &str) -> Result<()> {
        if listener(addr) != Some(self.pid) {
            return Err(FAILED.into());
        }
        // SAFETY: Use the verified process handle even if the PID changes hands.
        unsafe {
            TerminateProcess(*self.process, 0).map_err(|_| FAILED)?;
            if WaitForSingleObject(*self.process, 3000) != WAIT_OBJECT_0 {
                return Err("Ollama has not exited. Refresh setup.".into());
            }
        }
        Ok(())
    }
}
