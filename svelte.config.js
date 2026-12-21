import adapter from '@sveltejs/adapter-node';

const analyticsOrigins = (() => {
	const raw = process.env.PUBLIC_UMAMI_SCRIPT_URL?.trim();
	if (!raw) return [];
	try {
		return [new URL(raw).origin];
	} catch {
		return [];
	}
})();

/** @type {import('@sveltejs/kit').Config} */
const config = {
	compilerOptions: {
		// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
		runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
	},
	kit: {
		// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
		// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
		// See https://svelte.dev/docs/kit/adapters for more information about adapters.
		adapter: adapter(),
		csp: {
			mode: 'nonce',
			directives: {
				'default-src': ['self'],
				'script-src': ['self', 'https://static.cloudflareinsights.com', ...analyticsOrigins],
				'script-src-elem': ['self', 'https://static.cloudflareinsights.com', ...analyticsOrigins],
				'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
				'img-src': ['self', 'data:', 'https:', 'blob:'],
				'connect-src': [
					'self',
					'https://bsky.social',
					'https://*.api.bsky.app',
					'https://public.api.bsky.app',
					'https://plc.directory',
					'https://*.host.bsky.network',
					'https://cloudflareinsights.com',
					...analyticsOrigins
				],
				'font-src': ['self', 'data:', 'https://fonts.gstatic.com'],
				'object-src': ['none'],
				'base-uri': ['self'],
				'frame-ancestors': ['none'],
				'frame-src': ['self', 'https://www.youtube.com'],
				'form-action': ['self'],
				'report-uri': ['/api/csp-report']
			},
		}
	}
};

export default config;
