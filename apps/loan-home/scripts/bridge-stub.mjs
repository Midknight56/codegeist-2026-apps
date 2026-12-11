// Used only by the local preview build, where there is no Atlassian frame.
export const invoke = () => Promise.reject(new Error('No bridge in the local preview'));
export const router = { open: async () => undefined };
export const requestJira = async () => ({ ok: false });
