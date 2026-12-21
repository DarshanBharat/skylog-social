<script lang="ts">
  import { fade, scale } from 'svelte/transition';
  import { toast } from '$lib/toast.svelte';
  import { auth } from '$lib/atproto/auth.svelte';

  interface Props {
    isOpen: boolean;
    subjectType: 'game_log' | 'review' | 'profile' | 'group' | 'group_message' | 'bluesky_post' | 'user';
    subjectId: string;
    reportedUserDid?: string;
    onClose: () => void;
  }

  let { isOpen = $bindable(), subjectType, subjectId, reportedUserDid, onClose }: Props = $props();

  let description = $state('');
  let isSubmitting = $state(false);

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!auth.user) {
      toast.show('Please sign in to report content.', 'error');
      return;
    }

    isSubmitting = true;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      const serviceAuthToken = await auth.getServiceAuthToken();
      if (serviceAuthToken) headers.Authorization = `Bearer ${serviceAuthToken}`;

      const res = await fetch('/api/reports', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subjectType,
          subjectId,
          reason: 'other',
          reportedUserDid: reportedUserDid || undefined,
          description: description.trim() || undefined
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit report');
      }

      toast.show('Report submitted successfully. Thank you!', 'success');
      description = '';
      onClose();
    } catch (err: any) {
      toast.show(err.message || 'Failed to submit report', 'error');
    } finally {
      isSubmitting = false;
    }
  }
</script>

{#if isOpen}
  <div class="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-[60]" transition:fade={{ duration: 150 }}>
    <div role="dialog" aria-modal="true" aria-labelledby="report-modal-title" class="w-full max-w-md bg-[#131313] border border-[#262626] rounded-sm p-6 shadow-2xl space-y-4 text-left relative" transition:scale={{ duration: 150, start: 0.95 }}>
      
      <!-- Header -->
      <div class="flex items-center justify-between border-b border-[#262626] pb-3">
        <h2 id="report-modal-title" class="font-sans font-bold text-[18px] text-white tracking-tight uppercase">Report Content</h2>
        <button onclick={onClose} class="text-zinc-500 hover:text-white transition-colors flex items-center p-1" aria-label="Close dialog">
          <span class="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <form onsubmit={handleSubmit} class="space-y-4 pt-1">
        <!-- Description Textarea -->
        <div class="space-y-1.5">
          <label for="report-desc" class="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">Report Details (Optional)</label>
          <textarea
            id="report-desc"
            bind:value={description}
            placeholder="Describe what looks wrong with this content..."
            rows="4"
            class="w-full bg-zinc-900 border border-[#262626] rounded-sm py-2 px-3 font-sans text-[12.5px] text-white placeholder-zinc-700 focus:outline-none focus:border-[#f38020] resize-none"
          ></textarea>
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onclick={onClose}
            class="bg-transparent hover:bg-white/5 border border-[#262626] text-zinc-400 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider py-2.5 px-4 rounded-sm transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            class="bg-[#f38020] hover:bg-white disabled:opacity-50 text-[#002019] hover:text-black font-mono text-[10px] font-bold uppercase tracking-wider py-2.5 px-4 rounded-sm transition-colors cursor-pointer"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
