/**
 * Demo accounts, sample data, practice money and the reset button. On while developing.
 * A production server leaves them off unless SKACE_DEMO=1 is set.
 */
export const isDemoMode = () =>
  process.env.SKACE_DEMO === "1" || process.env.NODE_ENV !== "production"
