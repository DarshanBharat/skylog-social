class ToastStore {
  current = $state<{ message: string; type: 'success' | 'error' | 'info'; id: number } | null>(null);
  timeout: any = null;

  show(message: string, type: 'success' | 'error' | 'info' = 'info') {
    if (typeof window === 'undefined') return;
    clearTimeout(this.timeout);
    this.current = { message, type, id: Date.now() };
    this.timeout = setTimeout(() => {
      this.current = null;
    }, 4000);
  }

  dismiss() {
    this.current = null;
    clearTimeout(this.timeout);
  }
}

export const toast = new ToastStore();
