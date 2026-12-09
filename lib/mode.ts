import { hasCredentials } from './google';
export const isDemo = () => process.env.DEMO_MODE === '1' || !hasCredentials();
