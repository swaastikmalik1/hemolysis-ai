import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

let tokenGetter = null;
export const setTokenGetter = (fn) => {
  tokenGetter = fn;
};

export const api = axios.create({ baseURL: API });
api.interceptors.request.use(async (config) => {
  if (tokenGetter) {
    const t = await tokenGetter();
    if (t) config.headers.Authorization = `Bearer ${t}`;
  }
  return config;
});

export const errMsg = (e) => {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  return e?.message || "Request failed";
};

export async function download(path, filename) {
  const res = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function streamPost(path, onEvent) {
  const t = tokenGetter ? await tokenGetter() : null;
  const res = await fetch(`${API}${path}`, { method: "POST", headers: { Authorization: `Bearer ${t}` } });
  if (!res.ok) {
    let msg = "Request failed";
    try {
      msg = (await res.json()).detail || msg;
    } catch {}
    throw new Error(msg);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop();
    for (const e of events) if (e.startsWith("data: ")) onEvent(JSON.parse(e.slice(6)));
  }
}
