/**
 * The pages anyone may be shown, and that search engines may list: the home page, a stage page, a module page.
 * Everything else (sign-in, the supervisor and report screens, a person's own walkthrough, practice and reflection
 * pages, and addresses that do not exist) is private and carries `noindex`.
 * Keep this in step with PRIVATE_PATHS in scripts/seo.ts and with public/_headers.
 */
const PUBLIC = /^\/(s\/[a-z0-9][a-z0-9-]*(\/m\/[a-z0-9][a-z0-9-]*)?)?\/?$/;

export const isPublicPath = (pathname: string): boolean => PUBLIC.test(pathname);
