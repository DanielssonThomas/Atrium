import { mount } from 'svelte';
import { desktop, labMode, services } from './libs/native';
import WorkspacePage from './app/pages/WorkspacePage.svelte';
import LabPage from './app/pages/LabPage.svelte';
import './libs/ui/theme/tokens.css';

const target = document.body;
void labMode()
  .then((lab) => {
    if (lab) mount(LabPage, { target, props: { desktop } });
    else mount(WorkspacePage, { target, props: { services } });
  })
  .catch(() => {
    target.textContent = 'Open the Atrium desktop application to connect to the local workspace.';
  });
