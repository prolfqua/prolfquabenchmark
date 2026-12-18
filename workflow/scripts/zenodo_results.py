"""Upload the viewer's tables as a new version of the prolfquabenchmark results record on Zenodo; publish only with
--publish.

The viewer reads the latest published version of the record, whose concept record id is in viewer/zenodo.json; the
first run creates the record and writes that file. Each run opens a draft version, drops the files it carried over,
uploads the tables of results/viewer/data (run.json and the Parquet files), checks each MD5 and sets the metadata
(version: the prolfquabenchmark version and when the tables were written, from run.json). The draft's id is kept in
results/zenodo_results_draft.json, so a rerun resumes the draft. Reads ~/.zenodo_token, never prints it.

    python workflow/scripts/zenodo_results.py [--publish]
"""

from __future__ import annotations

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

API = "https://zenodo.org/api"
DATA = Path("results/viewer/data")
CONCEPT = Path("viewer/zenodo.json")
DRAFT = Path("results/zenodo_results_draft.json")
SITE = "https://prolfqua.github.io/prolfquabenchmark/"

DESCRIPTION = f"""<p>The tables one approved run of the <a href="https://github.com/prolfqua/prolfquabenchmark">prolfquabenchmark</a> pipeline writes for its viewer, <a href="{SITE}">{SITE}</a>, which reads the latest version of this record and computes every score from them. Each version holds one run.</p>
<ul>
<li><code>contrasts_&lt;dataset&gt;.parquet</code>: the contrasts (log fold change, t statistic, p-value, adjusted p-value) of every method fitted to the dataset</li>
<li><code>proteins_&lt;dataset&gt;.parquet</code>: its proteins: organism, observed peptides, contaminant flag</li>
<li><code>observed_&lt;dataset&gt;.parquet</code>: the protein and contrast pairs observed in at least one sample of a compared group</li>
<li><code>datasets</code>, <code>methods</code>, <code>method_styles</code>, <code>preprocessing</code>: the ground truth and preprocessing of each dataset; the tool version, input and fit time of each method</li>
<li><code>history_hits</code>, <code>history_timings</code>, <code>prolfqua_changes</code>: the true and false positives and step timings of the score history, and the prolfqua changes that can move a result</li>
<li><code>missingness_p_values</code>, <code>missingness_jobs</code>, <code>missingness_cells</code>, <code>calibration</code>: the simulations</li>
<li><code>run.json</code>: the prolfquabenchmark version and when the tables were written</li>
</ul>"""


def metadata(run: dict[str, object]) -> dict[str, object]:
    """The record's metadata; its version names the run."""
    return {
        "upload_type": "dataset",
        "title": "prolfquabenchmark results: the tables of the benchmark viewer",
        "creators": [{"name": "Wolski, Witold", "affiliation": "ETH Zurich / FGCZ"}],
        "description": DESCRIPTION,
        "version": f"{run['prolfquabenchmark']} ({run['written']})",
        "license": "cc-by-4.0",
        "keywords": ["proteomics", "label-free quantification", "differential expression", "benchmark", "prolfqua"],
        "related_identifiers": [
            {
                "identifier": "https://github.com/prolfqua/prolfquabenchmark",
                "relation": "isSupplementTo",
                "resource_type": "software",
            },
            {"identifier": "10.5281/zenodo.25157099", "relation": "isDerivedFrom", "resource_type": "dataset"},
        ],
    }


def call(method: str, url: str, token: str, body: bytes | None = None, json_body: bool = True) -> dict[str, object]:
    """Send one authorised request and return the decoded JSON answer."""
    headers = {"Authorization": f"Bearer {token}"}
    if body is not None:
        headers["Content-Type"] = "application/json" if json_body else "application/octet-stream"
    request = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(request, timeout=600) as response:
        return json.loads(response.read() or b"{}")


def new_version(concept: str, token: str) -> dict[str, object]:
    """Open a draft version of the latest published version of ``concept``, without the files it carried over."""
    latest = call("GET", f"{API}/records/{concept}/versions/latest", token)
    opened = call("POST", f"{API}/deposit/depositions/{latest['id']}/actions/newversion", token)
    draft = call("GET", opened["links"]["latest_draft"], token)  # type: ignore[index]
    for carried in draft["files"]:  # type: ignore[union-attr]
        call("DELETE", carried["links"]["self"], token)  # type: ignore[index]
    return call("GET", draft["links"]["self"], token)  # type: ignore[index]


def open_draft(token: str) -> dict[str, object]:
    """The draft of an earlier run if it is unpublished, else a new version; the record itself on the first run."""
    if DRAFT.is_file():
        deposition = call("GET", f"{API}/deposit/depositions/{json.loads(DRAFT.read_text())['id']}", token)
        if not deposition["submitted"]:
            return deposition
    if CONCEPT.is_file():
        deposition = new_version(json.loads(CONCEPT.read_text())["concept"], token)
    else:
        deposition = call("POST", f"{API}/deposit/depositions", token, b"{}")
        CONCEPT.write_text(json.dumps({"concept": str(deposition["conceptrecid"])}) + "\n")
    DRAFT.write_text(json.dumps({"id": deposition["id"]}) + "\n")
    return deposition


def main(publish: bool) -> None:
    """Open or resume the draft, upload and check the tables, set the metadata; publish if asked."""
    token = (Path.home() / ".zenodo_token").read_text().strip()
    run = json.loads((DATA / "run.json").read_text())
    files = [DATA / "run.json", *sorted(DATA.glob("*.parquet"))]
    deposition = open_draft(token)
    identifier = deposition["id"]
    present = {f["filename"]: f for f in deposition["files"]}  # type: ignore[union-attr]
    for name in present.keys() - {path.name for path in files}:
        call("DELETE", present[name]["links"]["self"], token)
        print(f"{name}: not in {DATA}, deleted from the draft")
    bucket = deposition["links"]["bucket"]  # type: ignore[index]
    for path in files:
        content = path.read_bytes()
        md5 = hashlib.md5(content).hexdigest()
        if path.name in present and present[path.name]["checksum"] == md5:
            print(f"{path.name}: already uploaded, md5 matches")
            continue
        answer = call("PUT", f"{bucket}/{path.name}", token, content, json_body=False)
        if answer["checksum"] != f"md5:{md5}":
            sys.exit(f"{path.name}: Zenodo has {answer['checksum']}, local md5:{md5}")
        print(f"{path.name}: uploaded, md5 matches")
    body = json.dumps({"metadata": metadata(run)}).encode()
    draft = call("PUT", f"{API}/deposit/depositions/{identifier}", token, body)
    print(f"draft {identifier}, version {metadata(run)['version']}: {draft['links']['html']}")  # type: ignore[index]
    if publish:
        published = call("POST", f"{API}/deposit/depositions/{identifier}/actions/publish", token)
        DRAFT.unlink()
        print(f"published record {published['record_id']}: {published['links']['record_html']}")  # type: ignore[index]


if __name__ == "__main__":
    main("--publish" in sys.argv[1:])
