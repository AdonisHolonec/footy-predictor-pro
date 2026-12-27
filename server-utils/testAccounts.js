/**
 * The accounts the automatic checks sign in with after every publish. Their addresses
 * end in `.test`, an ending reserved for testing (RFC 2606) that no real person can have.
 *
 * @param {string|null|undefined} email
 * @returns {boolean}
 */
export const isTestAccount = (email) => /\.test$/i.test(String(email ?? "").trim());
