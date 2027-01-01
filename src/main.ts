import { mount } from 'svelte';
import { desktop } from './libs/native';
import LabPage from './app/pages/LabPage.svelte';
import './libs/ui/theme/tokens.css';

mount(LabPage, { target: document.body, props: { desktop } });
