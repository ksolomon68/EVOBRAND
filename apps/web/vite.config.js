import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Fingerprint of the universe scenes and flight videos. Their file names stay
// the same when they are replaced, and browsers keep them for hours (videos)
// to a month (images), so universe.js adds ?v=<this> to every request: a
// changed file means a new URL, and visitors get it on their next visit.
function universeVersion() {
	const dir = path.resolve(__dirname, 'public/universe');
	const hash = crypto.createHash('sha1');
	const walk = (d) => {
		for (const ent of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
			const full = path.join(d, ent.name);
			hash.update(path.relative(dir, full));
			if (ent.isDirectory()) walk(full);
			else hash.update(fs.readFileSync(full));
		}
	};
	try {
		walk(dir);
	} catch {
		return '';
	}
	return hash.digest('hex').slice(0, 10);
}

export default defineConfig({
	plugins: [react()],
	define: {
		__UNIVERSE_V__: JSON.stringify(universeVersion()),
	},
	server: {
		port: 3000,
		cors: true,
		allowedHosts: true,
	},
	resolve: {
		extensions: ['.jsx', '.js', '.tsx', '.ts', '.json'],
		alias: {
			'@': path.resolve(__dirname, './src'),
		},
		// Prevent multiple React instances (fixes @react-pdf/renderer hook errors)
		dedupe: ['react', 'react-dom'],
	},
	build: {
		rollupOptions: {
			output: {
				// Keep the framework in its own long-cached chunk so page chunks stay small.
				manualChunks: {
					react: ['react', 'react-dom', 'react-router-dom'],
				},
			},
		},
	},
});
