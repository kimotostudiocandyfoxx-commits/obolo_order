# QA harness server: kit-serve.py <build dir> <port>. /lab/plaza-kit = the bundled kit page (entry-kit.tsx), /lab/moon3d = an empty page (the rocket flies there), everything else = the build dir.
import http.server, os, sys
D, PORT = sys.argv[1], int(sys.argv[2])
open(os.path.join(D, 'moon.html'), 'w').write('<!doctype html><title>moon</title><canvas></canvas>')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, path):
        r = path.split('?')[0].split('#')[0].strip('/')
        return os.path.join(D, {'lab/plaza-kit': 'lab.html', 'lab/moon3d': 'moon.html'}.get(r, r)) if '..' not in r else D
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), lambda *a, **k: H(*a, directory=D, **k)).serve_forever()
