import { LOGIN_LIMIT, WINDOW_MS, loginSeverity } from "../rules.js";

export const users = ["Asha", "Ravi", "Sam"];
export const networks = {
  Campus: "192.0.2.10",
  Home: "192.0.2.20",
};
export const initialPractice = {
  user: users[0],
  ip: networks.Campus,
  now: 0,
  history: [],
  failures: [],
};

export function counts({ failures, user, ip }) {
  return {
    ip: failures.filter((event) => event.ip === ip).length,
    user: failures.filter((event) => event.user === user).length,
  };
}

// Keep the complete rolling window even when more than 100 rows are recorded.
function advance(state, ms) {
  const now = state.now + ms;
  return {
    ...state,
    now,
    failures: state.failures.filter((e) => now - e.time <= WINDOW_MS),
  };
}

function record(state, failed) {
  const next = advance(state, 1000);
  const event = { user: next.user, ip: next.ip, time: next.now, failed };
  if (failed) next.failures.push(event);
  const n = counts(next);
  const row = {
    ...event,
    ipLevel: failed ? loginSeverity(n.ip) : "Low",
    userLevel: failed ? loginSeverity(n.user) : "Low",
  };
  return { ...next, history: [row, ...state.history.slice(0, 99)] };
}

export function practiceReducer(state, action) {
  switch (action.type) {
    case "user":
      return { ...state, user: action.value };
    case "ip":
      return { ...state, ip: action.value };
    case "success":
      return record(state, false);
    case "failure":
      return record(state, true);
    case "advance":
      return advance(state, WINDOW_MS + 60000);
    case "reset":
      return initialPractice;
    case "shared":
    case "roaming": {
      let example = initialPractice;
      for (let i = 0; i < LOGIN_LIMIT; i++) {
        if (i === Math.ceil(LOGIN_LIMIT / 2)) {
          example =
            action.type === "shared"
              ? { ...example, user: users[1] }
              : { ...example, ip: networks.Home };
        }
        example = record(example, true);
      }
      return example;
    }
    default:
      return state;
  }
}
