"""_protected_runtime boot shim (E376).  slim_apk.py stores this file in the APK's chaquopy/app.imy under the name
_protected_runtime.py, in place of the 330 MB frozen _protected_runtime.pyc, which now ships byte-for-byte unchanged in
the downloaded resources at <files>/efr/python/_protected_runtime.pyc (verified by SHA256 like every resource).

Importing _protected_runtime therefore loads the real frozen runtime from that file and puts it in sys.modules under
the same name, so every existing caller (Java getModule("_protected_runtime"), `import _protected_runtime`) is unchanged.
The frozen bytes are never rebuilt or edited here (FROZEN_ONLY rule): only their location changes.

Module overlay (E380): a module fixed after the runtime was published ships as an encrypted payload in the small
_protected_overlay module inside the APK's app.imy, so the 348 MB runtime resource stays byte-identical and players only
download the APK delta.  The overlay names, per module, the SHA256 of the payload it replaces; any other base payload
(wrong/unknown runtime) blocks the start instead of mixing code from different builds.  The effect is the same
_PAYLOADS.update(...) the builders previously appended inside the runtime itself.
"""
import hashlib
import importlib.machinery
import importlib.util
import os
import sys

_RELATIVE = os.path.join('efr', 'python', '_protected_runtime.pyc')


def _files_roots():
    # Chaquopy sets HOME to Context.getFilesDir(); the app.imy extraction folder is
    # <files>/chaquopy/AssetFinder/app/, four levels below files.  Try both, HOME first.
    roots = []
    home = os.environ.get('HOME')
    if home:
        roots.append(home)
    here = os.path.abspath(globals().get('__file__') or '')
    if here:
        up = here
        for _ in range(4):
            up = os.path.dirname(up)
        roots.append(up)
    return roots


def _locate():
    for root in _files_roots():
        candidate = os.path.join(root, _RELATIVE)
        if os.path.isfile(candidate):
            return candidate
    raise ImportError('RESOURCES_REQUIRED frozen runtime not installed (' + _RELATIVE + ')', name=__name__)


def _load():
    path = _locate()
    loader = importlib.machinery.SourcelessFileLoader(__name__, path)
    spec = importlib.util.spec_from_file_location(__name__, path, loader=loader)
    module = importlib.util.module_from_spec(spec)
    sys.modules[__name__] = module          # the import statement returns sys.modules[name] after this file runs
    try:
        loader.exec_module(module)
        apply_overlay(module.__dict__)
    except BaseException:
        sys.modules.pop(__name__, None)     # a failed load must not leave a half-initialised runtime behind
        raise
    return module


def apply_overlay(runtime, overlay=None):
    """Replace frozen payloads with the APK's overlay before any business module is imported."""
    if overlay is None:
        try:
            import _protected_overlay as overlay
        except ModuleNotFoundError as error:
            if error.name != '_protected_overlay':
                raise
            return ()                       # builds without an overlay (1.0.0 - 1.0.4)
        overlay = vars(overlay)
    payloads = runtime['_PAYLOADS']
    new, base = overlay['PAYLOADS'], overlay['BASE']
    if set(new) != set(base):
        raise ImportError('OVERLAY_INVALID payload/base names differ', name=__name__)
    for name in sorted(new):
        current = payloads.get(name)
        if current == new[name]:
            continue                        # the runtime already carries this payload
        if current is None or hashlib.sha256(current).hexdigest() != base[name]:
            raise ImportError('OVERLAY_BASE_MISMATCH ' + name + ': the installed runtime is not the one this APK was built on',
                              name=__name__)
    payloads.update(new)
    return tuple(sorted(new))


if __name__ == '_protected_runtime':        # builders/tests exec this file under another name to reuse apply_overlay
    _load()
