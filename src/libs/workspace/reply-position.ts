// Native browser slots own the middle of the stage. Reserve a chip outside that rectangle.
export function position(node: HTMLElement) {
  const main = node.closest('main');
  if (!main) return;
  const compose = main.querySelector<HTMLElement>('.compose');
  const flower = main.querySelector<HTMLElement>('.emblem.art');
  const controls = main.querySelector<HTMLElement>('nav');
  const observer = new ResizeObserver(update);
  const changes = new MutationObserver(update);
  function update() {
    if (!main) return;
    const top = (controls?.getBoundingClientRect().bottom || 58) + 10;
    const bottom = (compose?.getBoundingClientRect().top || window.innerHeight - 118) - 32;
    const lotus = flower?.getBoundingClientRect();
    const corner = main.querySelector('[data-corner-lotus]')?.getBoundingClientRect();
    if (corner) node.style.setProperty('--anchor-x', corner.right + 'px');
    const available = Math.max(0, bottom - top);
    const tools = main.querySelector('[data-workspace-tools]');
    const card = main.querySelector('[data-surface]:not([hidden])');
    const small = !!tools || !!card || available < 186 || (lotus && lotus.width > innerWidth - 294);
    node.classList.toggle('dock', !!small);
    node.style.setProperty('--reading-height', available + 'px');
    node.style.setProperty('--edge', Math.max(top, Math.min(bottom - 156, (lotus?.top ?? top) - 162)) + 'px');
  }
  for (const item of [compose, flower, controls, main]) if (item) observer.observe(item);
  changes.observe(main, { subtree: true, childList: true, attributeFilter: ['hidden'] });
  update();
  return () => {
    observer.disconnect();
    changes.disconnect();
  };
}
