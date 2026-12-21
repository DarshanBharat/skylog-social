<script lang="ts">
  import { onMount } from 'svelte'
  let q = $state('')
  let results = $state<{ id: number; name: string; poster: string | null }[]>([])
  let loading = $state(false)

  async function search() {
    if (!q) return
    loading = true
    try {
      const res = await fetch(`/api/igdb/posters?q=${encodeURIComponent(q)}`)
      results = await res.json()
    } catch (e) {
      console.error(e)
      results = []
    } finally {
      loading = false
    }
  }

  // optional demo search
  onMount(() => {
    q = 'zelda'
    search()
  })
</script>

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px }
  img { width: 100%; height: auto; border-radius: 6px }
</style>

<div>
  <h1>IGDB Posters</h1>
  <div>
    <input bind:value={q} placeholder="Search games..." />
    <button onclick={search} disabled={loading}>Search</button>
  </div>

  {#if loading}
    <p>Loading…</p>
  {/if}

  <div class="grid">
    {#each results as r}
      <div>
        <p>{r.name}</p>
        {#if r.poster}
          <img src={r.poster} alt={r.name} />
        {:else}
          <div style="width:100%;height:220px;background:#eee;display:flex;align-items:center;justify-content:center">No poster</div>
        {/if}
      </div>
    {/each}
  </div>
</div>
