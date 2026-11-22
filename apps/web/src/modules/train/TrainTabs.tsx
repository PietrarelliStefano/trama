/** Which tab of Trama Train a hash opens (the tabs themselves are in the suite bar, `SuiteNav`). */
export type TrainTab = "week" | "season" | "model" | "method" | "library" | "players";

export const trainTabOf = (hash: string): TrainTab =>
  /^#\/settimana\/stagione/.test(hash)
    ? "season"
    : /^#\/settimana\/modello/.test(hash)
      ? "model"
      : /^#\/settimana\/libreria/.test(hash)
        ? "library"
        : /^#\/settimana\/giocatori/.test(hash)
          ? "players"
          : /^#\/settimana\/metodo/.test(hash)
            ? "method"
            : "week";
