/** Fixed into the code by the build (scripts/emulator-hosts.mjs), each as `host:port`. */
declare const __EMULATOR_HOSTS__: { auth: string; firestore: string };

export function authEmulatorUrl(): string {
  return `http://${__EMULATOR_HOSTS__.auth}`;
}

export function firestoreEmulatorAddress(): { host: string; port: number } {
  const address = __EMULATOR_HOSTS__.firestore;
  const colon = address.lastIndexOf(':');
  return { host: address.slice(0, colon), port: Number(address.slice(colon + 1)) };
}
