import { layoutNotice } from './review';

// A response only speaks for its own request and grant. A timeout ends observation,
// never the operation; the client must reconcile before another layout request.
export class Receipt {
  notice = $state('');
  private sequence = 0;
  private timer?: ReturnType<typeof setTimeout>;
  clear() {
    ++this.sequence;
    clearTimeout(this.timer);
    this.notice = '';
  }
  observe(result: object) {
    this.clear();
    const ticket = this.sequence;
    const finish = (answer: object) => {
      if (ticket !== this.sequence) return;
      ++this.sequence;
      clearTimeout(this.timer);
      this.notice = layoutNotice(answer);
    };
    const unknown = () => finish({ status: 'unknown' });
    this.notice = 'Awaiting layout receipt';
    this.timer = setTimeout(unknown, 10000);
    void Promise.resolve(result).then(finish, unknown);
  }
}
