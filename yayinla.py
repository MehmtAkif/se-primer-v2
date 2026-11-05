"""model/ klasörünü Hugging Face model reposuna yükler ve uygulamayı o commit'e SABİTLER.

    hf auth login                                  # bir kez, "write" yetkili token ile (token repoya girmez)
    python yayinla.py --repo <kullanici>/se-primer-v2-risk

Ne yapar?
  1. model/ (model.onnx, config.json, README.md) → HF model reposu (public), tek commit.
  2. Commit hash'ini alır → site.json'daki model.taban'ı
     https://huggingface.co/<repo>/resolve/<commit>/ yapar (main'e DEĞİL, commit'e sabit).
  3. Önceki sabit commit'i site.json → onceki_model'e yazar (rollback için).
  4. HF'den geri indirip yerel artefaktla sha256 karşılaştırır.
"""
import argparse
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

KOK = Path(__file__).resolve().parent
MODEL_DIR = KOK / "model"
SITE = KOK / "site.json"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="kullanici/repo-adi")
    ap.add_argument("--mesaj", default=None, help="commit mesajı")
    args = ap.parse_args()

    from huggingface_hub import HfApi

    api = HfApi()
    try:
        kullanici = api.whoami()["name"]
    except Exception:
        sys.exit("✗ HF girişi yok. Önce:  hf auth login")
    config = json.loads((MODEL_DIR / "config.json").read_text(encoding="utf-8"))
    surum = config["version"]
    print(f"• HF kullanıcı: {kullanici} · repo: {args.repo} · sürüm: {surum}")

    api.create_repo(args.repo, repo_type="model", private=False, exist_ok=True)
    bilgi = api.upload_folder(
        repo_id=args.repo, repo_type="model", folder_path=str(MODEL_DIR),
        allow_patterns=["model.onnx", "config.json", "README.md"],
        commit_message=args.mesaj or f"{surum}: model.onnx + config.json + model kartı",
    )
    commit = bilgi.oid
    taban = f"https://huggingface.co/{args.repo}/resolve/{commit}/"
    print(f"✓ yüklendi · commit {commit}")

    site = json.loads(SITE.read_text(encoding="utf-8"))
    if site.get("model", {}).get("commit"):
        site["onceki_model"] = site["model"]
    site["model"] = {"surum": surum, "repo": args.repo, "commit": commit, "taban": taban}
    SITE.write_text(json.dumps(site, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"✓ site.json sabitlendi → {taban}model.onnx")

    with urllib.request.urlopen(taban + "model.onnx", timeout=60) as r:
        uzak = r.read()
    yerel = (MODEL_DIR / "model.onnx").read_bytes()
    if hashlib.sha256(uzak).digest() != hashlib.sha256(yerel).digest():
        sys.exit("✗ HF'den inen model.onnx yerel dosyayla aynı değil!")
    print(f"✓ HF'deki dosya yerel artefaktla birebir aynı (sha256 {hashlib.sha256(yerel).hexdigest()[:16]}…)")
    print(f"  Model sayfası: https://huggingface.co/{args.repo}/tree/{commit}")


if __name__ == "__main__":
    main()
