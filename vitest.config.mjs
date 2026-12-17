import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.{js,mjs,ts}'],
        server: {
            deps: {
                inline: ['@material/material-color-utilities', '@sandlada/mcu-helper'],
            },
        },
    },
});
