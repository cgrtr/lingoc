"""Sabit APK imza anahtarı: LINGOC_KEY gizli değerinden her seferinde AYNI anahtarı üretir.
Anahtar yalnızca CI makinesinde oluşur; depoya hiçbir şey yazılmaz.
Kullanım: LINGOC_KEY=... python3 key.py ~/.android/debug.keystore"""
import os, sys, hashlib, datetime
from Crypto.PublicKey import RSA
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.serialization import pkcs12

seed = os.environ["LINGOC_KEY"].encode()
class Stream:
    def __init__(s): s.c = 0; s.buf = b""
    def __call__(s, n):
        while len(s.buf) < n:
            s.buf += hashlib.sha512(b"lingoc-apk|" + seed + b"|" + str(s.c).encode()).digest(); s.c += 1
        out, s.buf = s.buf[:n], s.buf[n:]; return out
rsa = RSA.generate(2048, randfunc=Stream())
key = serialization.load_der_private_key(rsa.export_key("DER", pkcs=8), None)
name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Lingoc")])
cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(int.from_bytes(hashlib.sha256(b"serial" + seed).digest()[:8], "big"))
        .not_valid_before(datetime.datetime(2026, 1, 1)).not_valid_after(datetime.datetime(2076, 1, 1))
        .sign(key, hashes.SHA256()))
os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
open(sys.argv[1], "wb").write(pkcs12.serialize_key_and_certificates(
    b"androiddebugkey", key, cert, None, serialization.BestAvailableEncryption(b"android")))
print("imza sertifikası SHA-256:", hashlib.sha256(cert.public_bytes(serialization.Encoding.DER)).hexdigest()[:16])
