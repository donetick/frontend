// Mirrors AuthProviderType in dt-core (internal/user/model/model.go): a
// non-zero provider means the account has no Donetick password at all --
// credentials live with Google/Apple/the SSO server.
export const AUTH_PROVIDER = {
  DONETICK: 0,
  OAUTH2: 1,
  GOOGLE: 2,
  APPLE: 3,
}

// Servers that predate the field only ever had password accounts.
export const hasLocalPassword = userProfile =>
  (userProfile?.provider ?? AUTH_PROVIDER.DONETICK) === AUTH_PROVIDER.DONETICK
