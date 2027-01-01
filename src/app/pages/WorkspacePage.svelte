<script lang="ts">
  import { Profiles } from '../../libs/profiles';
  import { AudioGate } from '../../libs/voice';
  import type { Services } from '../../libs/native';
  let { services }: { services: Services } = $props();
  import { WorkspaceTemplate } from '../../libs/workspace';
  const profiles = new Profiles();
  const drafts = new Map<string, string>();
  const gate = new AudioGate();
</script>

{#key profiles.current.id}
  <WorkspaceTemplate {profiles} {drafts} {services} {gate} />
{/key}
