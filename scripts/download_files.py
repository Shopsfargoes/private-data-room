import csv, getpass, hashlib, json, pathlib, sys, urllib.parse, urllib.request

url, out = sys.argv[1], pathlib.Path(sys.argv[2])
key = getpass.getpass("Supabase secret key (hidden as you paste): ").strip()

def get(path):
    request = urllib.request.Request(url + path,
        headers={"apikey": key, "Authorization": "Bearer " + key})
    with urllib.request.urlopen(request, timeout=300) as response:
        return response.read()

rows = []
while True:
    page = json.loads(get("/rest/v1/document_versions"
        "?select=document_id,version_number,original_filename,storage_path,size_bytes"
        f"&order=id&limit=500&offset={len(rows)}"))
    if not page:
        break
    rows += page

failed = 0
with open(out / "manifest.csv", "w", newline="") as handle:
    manifest = csv.writer(handle)
    manifest.writerow(["document_id", "version", "filename", "path", "sha256"])
    for row in rows:
        try:
            data = get("/storage/v1/object/documents/" + urllib.parse.quote(row["storage_path"]))
            if len(data) != row["size_bytes"]:
                raise ValueError("size does not match")
            target = out / "files" / row["storage_path"]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            manifest.writerow([row["document_id"], row["version_number"],
                row["original_filename"], row["storage_path"], hashlib.sha256(data).hexdigest()])
        except Exception as error:
            failed += 1
            print(f"FAILED: {row['original_filename']}: {error}")

print(f"{len(rows) - failed} of {len(rows)} files saved.")
sys.exit(1 if failed else 0)