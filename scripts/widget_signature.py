"""Verify the owner-local W3C widget signature profile with system tools."""
import base64
from datetime import datetime, timezone
import hashlib
import hmac
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
from urllib.parse import unquote
from xml.dom import Node, minidom
import zipfile

from local_config import manifest_identity
from private_files import private_path, secret_content

DS = 'http://www.w3.org/2000/09/xmldsig#'
XMLNS = 'http://www.w3.org/2000/xmlns/'
SIGNATURES = {'author-signature.xml', 'signature1.xml'}
CANON = {
    'http://www.w3.org/TR/2001/REC-xml-c14n-20010315': '--c14n',
    'http://www.w3.org/2006/12/xml-c14n11': '--c14n11',
    'http://www.w3.org/2001/10/xml-exc-c14n#': '--exc-c14n',
}
DIGESTS = {
    'http://www.w3.org/2001/04/xmlenc#sha256': 'sha256',
    'http://www.w3.org/2001/04/xmlenc#sha512': 'sha512',
}
METHODS = {
    'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256': 'sha256',
    'http://www.w3.org/2001/04/xmldsig-more#rsa-sha512': 'sha512',
}


class SignatureError(ValueError):
    pass


def cli(args, data=None):
    result = subprocess.run(args, input=data, capture_output=True, timeout=15)
    if result.returncode:
        raise SignatureError('System cryptographic verification rejected the widget.')
    return result.stdout


def direct(element, name):
    return [child for child in element.childNodes if child.nodeType == Node.ELEMENT_NODE and
            child.namespaceURI == DS and child.localName == name]


def single(element, name):
    values = direct(element, name)
    if len(values) != 1:
        raise SignatureError('Invalid signature structure.')
    return values[0]


def text(element):
    return ''.join(child.data for child in element.childNodes if child.nodeType in (Node.TEXT_NODE, Node.CDATA_SECTION_NODE))


def binary(element):
    try:
        return base64.b64decode(''.join(text(element).split()), validate=True)
    except ValueError:
        raise SignatureError('Invalid signature encoding.') from None


def canonical(element, method, xmllint):
    algorithm = method.getAttribute('Algorithm')
    if algorithm not in CANON or any(node.nodeType == Node.ELEMENT_NODE for node in method.childNodes):
        raise SignatureError('Unsupported XML signature canonicalization.')
    subtree = element.cloneNode(deep=True)
    bindings = {}
    ancestor = element
    while ancestor.nodeType == Node.ELEMENT_NODE:
        for key in ancestor.attributes.keys():
            if key == 'xmlns' or key.startswith('xmlns:'):
                bindings.setdefault(key, ancestor.getAttribute(key))
            if key.startswith('xml:'):
                raise SignatureError('Unsupported inherited XML signature attributes.')
        ancestor = ancestor.parentNode
    for key, value in bindings.items():
        subtree.setAttributeNS(XMLNS, key, value)

    def strip_comments(parent):
        for child in list(parent.childNodes):
            if child.nodeType == Node.COMMENT_NODE:
                parent.removeChild(child)
            else:
                strip_comments(child)
    strip_comments(subtree)
    return cli([xmllint, '--nonet', CANON[algorithm], '-'], subtree.toxml(encoding='UTF-8'))


def reference_data(signature, reference, archive, xmllint):
    uri = reference.getAttribute('URI')
    transforms = direct(reference, 'Transforms')
    if uri.startswith('#') and len(uri) > 1:
        nodes = [node for node in signature.getElementsByTagName('*') if node.getAttribute('Id') == uri[1:]]
        if len(nodes) != 1:
            raise SignatureError('Ambiguous local signature reference.')
        methods = direct(transforms[0], 'Transform') if len(transforms) == 1 else []
        if not transforms:
            method = signature.ownerDocument.createElement('Transform')
            method.setAttribute('Algorithm', next(iter(CANON)))
            methods = [method]
        if len(methods) != 1:
            raise SignatureError('Unsupported local XML signature transform.')
        return None, canonical(nodes[0], methods[0], xmllint)
    if transforms or not uri:
        raise SignatureError('Unsupported archive-entry signature transform.')
    name = unquote(uri)
    clean = PurePosixPath(name)
    if clean.is_absolute() or str(clean) != name or '..' in clean.parts or '\\' in name or re.search(r'[:?#]', name):
        raise SignatureError('Unexpected external or unsafe signature reference.')
    try:
        return name, archive.read(name)
    except KeyError:
        raise SignatureError('Signature references a missing entry.') from None


def verify_one(archive, name, required, xmllint, openssl):
    raw = archive.read(name)
    if len(raw) > 1024 * 1024 or re.search(rb'<!\s*(?:DOCTYPE|ENTITY)', raw, re.I) or b'\x00' in raw:
        raise SignatureError('Unsafe XML signature input.')
    try:
        signature = minidom.parseString(raw).documentElement
    except Exception:
        raise SignatureError('Invalid XML signature document.') from None
    if signature.namespaceURI != DS or signature.localName != 'Signature':
        raise SignatureError('Missing W3C signature element.')
    signed = single(signature, 'SignedInfo')
    method = single(signed, 'SignatureMethod').getAttribute('Algorithm')
    if method not in METHODS:
        raise SignatureError('Unsupported signature algorithm.')
    covered = set()
    for reference in direct(signed, 'Reference'):
        algorithm = single(reference, 'DigestMethod').getAttribute('Algorithm')
        if algorithm not in DIGESTS:
            raise SignatureError('Unsupported digest algorithm.')
        target, data = reference_data(signature, reference, archive, xmllint)
        if not hmac.compare_digest(hashlib.new(DIGESTS[algorithm], data).digest(), binary(single(reference, 'DigestValue'))):
            raise SignatureError('A signed widget entry did not match its digest.')
        if target:
            if target in covered:
                raise SignatureError('Duplicate file signature reference.')
            covered.add(target)
    if covered != required:
        raise SignatureError('Widget signatures do not cover every required entry.')
    certs = single(signature, 'KeyInfo').getElementsByTagNameNS(DS, 'X509Certificate')
    if not certs:
        raise SignatureError('Widget signing certificate is missing.')
    der = binary(certs[0])
    signing_data = canonical(signed, single(signed, 'CanonicalizationMethod'), xmllint)
    with tempfile.TemporaryDirectory(prefix='stevie-signature-') as directory:
        tmp = Path(directory)
        public_key = cli([openssl, 'x509', '-inform', 'DER', '-pubkey', '-noout'], der)
        dates = cli([openssl, 'x509', '-inform', 'DER', '-noout', '-startdate', '-enddate'], der).decode('ascii')
        try:
            bounds = dict(line.split('=', 1) for line in dates.splitlines())
            begin, end = [datetime.strptime(bounds[key], '%b %d %H:%M:%S %Y GMT').replace(tzinfo=timezone.utc)
                          for key in ('notBefore', 'notAfter')]
        except (ValueError, KeyError):
            raise SignatureError('The certificate validity period could not be verified.') from None
        if not begin <= datetime.now(timezone.utc) < end:
            raise SignatureError('The signing certificate is expired or not yet valid.')
        (tmp / 'public.pem').write_bytes(public_key)
        (tmp / 'signature.bin').write_bytes(binary(single(signature, 'SignatureValue')))
        cli([openssl, 'dgst', '-' + METHODS[method], '-verify', str(tmp / 'public.pem'),
             '-signature', str(tmp / 'signature.bin')], signing_data)
    return hashlib.sha256(der).hexdigest()


def verify(path, identity, xmllint, openssl):
    with zipfile.ZipFile(path) as archive:
        raw = archive.infolist()
        entries = {item.filename for item in raw if not item.is_dir()}
        if not SIGNATURES <= entries or len({item.filename for item in raw}) != len(raw):
            raise SignatureError('Widget signature entries are missing or ambiguous.')
        if sum(item.file_size for item in raw) > 96 * 1024 * 1024 or len(raw) > 1000:
            raise SignatureError('Signed widget exceeds verification limits.')
        for name in entries:
            path = PurePosixPath(name)
            if private_path(name) or path.is_absolute() or '..' in path.parts or '\\' in name or secret_content(archive.read(name)):
                raise SignatureError('Private or unsafe widget entry.')
        if 'config.xml' not in entries or manifest_identity(archive.read('config.xml')) != identity:
            raise SignatureError('Signed widget identity does not match the independent application.')
        payload = entries - SIGNATURES
        author = verify_one(archive, 'author-signature.xml', payload, xmllint, openssl)
        verify_one(archive, 'signature1.xml', payload | {'author-signature.xml'}, xmllint, openssl)
        return author
