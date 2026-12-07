// Signs the browser context in through the API (the session cookie is shared with the page).
// Logs in as the e2e user, and registers it the first time. Registering is throttled to
// 5/hour per IP, so reusing one account keeps reruns working.

async function csrfHeader(request, baseURL) {
  await request.get("/api/auth/csrf/");
  const { cookies } = await request.storageState();
  const token = cookies.find((c) => c.name === "csrftoken")?.value;
  if (!token) throw new Error("Django did not set a csrftoken cookie.");
  return { "X-CSRFToken": token, Referer: baseURL };
}

export async function signIn(request, baseURL, { username, password }) {
  const headers = await csrfHeader(request, baseURL);
  const login = await request.post("/api/auth/login/", { headers, data: { username, password } });
  if (login.ok()) return;

  const register = await request.post("/api/auth/register/", { headers, data: { username, password } });
  if (!register.ok()) {
    throw new Error(
      `Could not log in (${login.status()}: ${await login.text()}) or register ` +
        `(${register.status()}: ${await register.text()}) as "${username}".`,
    );
  }
}
