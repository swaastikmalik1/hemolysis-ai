"""Creates a Clerk dev test user + session token and smoke-tests the protected API."""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

import requests

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8001"
def _dev_secret(name="CLERK_SECRET_KEY"):
    if os.environ.get(name):
        return os.environ[name]
    for line in open("/app/backend/.env"):
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit(name + " is not set")


SK = _dev_secret()


def bapi(path, body=None, method="POST"):
    req = urllib.request.Request("https://api.clerk.com/v1" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": "Bearer " + SK, "Content-Type": "application/json", "User-Agent": "emergent-test"})
    return json.load(urllib.request.urlopen(req))


def token_for(email):
    users = bapi("/users?email_address=" + urllib.parse.quote(email), method="GET")
    user = users[0] if users else bapi("/users", {"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True})
    session = bapi("/sessions", {"user_id": user["id"]})
    return bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 3600})["jwt"]


if __name__ == "__main__":
    t = token_for("smoke+clerk_test@example.com")
    H = {"Authorization": f"Bearer {t}"}
    print("no-token", requests.get(f"{BASE}/api/overview").status_code)
    r = requests.post(f"{BASE}/api/predict/hemolysis", headers=H, json={"PATIENT_AGE": 70, "PATIENT_SEX": "Male", "PATIENT_RACE": None, "NURSING_UNIT": "UNIT_10",
                      "ENCOUNTER_TYPE": "Emergency", "MEDICAL_SERVICE": "Medical", "SPECIMEN_TYPE": "Blood", "COLLECTION_DAY": 3, "COLLECTION_TIME": 7})
    print("hemo", r.status_code, {k: r.json().get(k) for k in ("id", "probability", "risk_category", "threshold")})
    hid = r.json()["id"]
    r = requests.post(f"{BASE}/api/predict/pre_analytical", headers=H, json={"needle_gauge": 25, "collection_method": "IV catheter", "collection_site": "Hand/wrist",
                      "tourniquet_time_min": 90, "difficult_venipuncture": 1, "collection_attempts": 3, "tube_fill": "Underfilled", "transport_method": "Pneumatic tube", "processing_delay_min": 80})
    print("pre", r.status_code, r.json().get("probability"), r.json().get("risk_category"), len(r.json().get("observations", [])))
    pid = r.json()["id"]
    print("bad", requests.post(f"{BASE}/api/predict/pre_analytical", headers=H, json={"needle_gauge": 99}).status_code)
    for p in ("/api/overview", "/api/analytics", "/api/analytics/observed", "/api/models/info", "/api/xai/global/hemolysis", "/api/datasets",
              "/api/datasets/hemolysis/profile", "/api/datasets/pre_analytical/rows?page=2", f"/api/predictions/{hid}", "/api/predictions", "/api/settings",
              "/api/predictions/export", "/api/batch/template/hemolysis", f"/api/reports/prediction/{hid}", f"/api/reports/prediction/{pid}"):
        rr = requests.get(f"{BASE}{p}", headers=H)
        print(p, rr.status_code, len(rr.content))
    tpl = requests.get(f"{BASE}/api/batch/template/pre_analytical", headers=H).text + "21,Butterfly,Antecubital,abc,0,1,Adequate,Manual,10\n"
    v = requests.post(f"{BASE}/api/batch/validate", headers=H, data={"model_type": "pre_analytical"}, files={"file": ("t.csv", tpl, "text/csv")}).json()
    print("validate", v["valid_rows_count"], v["invalid_rows"], v["errors"][:1])
    requests.post(f"{BASE}/api/batch/{v['id']}/run", headers=H)
    for _ in range(20):
        j = requests.get(f"{BASE}/api/batch/{v['id']}", headers=H).json()
        if j["status"] != "running":
            break
        time.sleep(1)
    print("batch", j["status"], j.get("summary"))
    print("batch pdf", requests.get(f"{BASE}/api/reports/batch/{v['id']}", headers=H).status_code, "csv", requests.get(f"{BASE}/api/batch/{v['id']}/results.csv", headers=H).status_code)
    print("review", requests.patch(f"{BASE}/api/predictions/{hid}/review", headers=H, json={"review_status": "Reviewed", "note": "checked", "author": "Smoke"}).json()["review_status"])
    t2 = token_for("smoke2+clerk_test@example.com")
    print("isolation", requests.get(f"{BASE}/api/predictions/{hid}", headers={"Authorization": f"Bearer {t2}"}).status_code)
