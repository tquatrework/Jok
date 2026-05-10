#!/usr/bin/env python3
import http.server
import socketserver
import os
import mimetypes

PORT = 9999
GAME_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'game')

ALLOWED_EXTENSIONS = {'.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.ico', '.svg', '.webp'}

SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'",
    'Cache-Control': 'no-store',
}


class GameHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0].split('#')[0]
        # Directory index resolution
        if path == '/' or path == '':
            path = '/index.html'
        elif path in ('/skyjump', '/skyjump/'):
            path = '/skyjump/index.html'
        elif path in ('/minigolf', '/minigolf/'):
            path = '/minigolf/index.html'

        # Strip leading slash and normalize
        safe_path = os.path.normpath(path.lstrip('/'))

        # Block directory traversal
        if safe_path.startswith('..') or os.sep + '..' in safe_path:
            self._send_error(403, 'Forbidden')
            return

        file_path = os.path.realpath(os.path.join(GAME_DIR, safe_path))
        game_dir_real = os.path.realpath(GAME_DIR)

        # Ensure resolved path stays inside game dir
        if not file_path.startswith(game_dir_real + os.sep) and file_path != game_dir_real:
            self._send_error(403, 'Forbidden')
            return

        _, ext = os.path.splitext(file_path)
        if ext.lower() not in ALLOWED_EXTENSIONS:
            self._send_error(403, 'Forbidden')
            return

        if not os.path.isfile(file_path):
            self._send_error(404, 'Not Found')
            return

        mime_type, _ = mimetypes.guess_type(file_path)
        if not mime_type:
            mime_type = 'application/octet-stream'

        try:
            with open(file_path, 'rb') as f:
                content = f.read()
        except OSError:
            self._send_error(500, 'Internal Server Error')
            return

        self.send_response(200)
        self.send_header('Content-Type', mime_type)
        self.send_header('Content-Length', str(len(content)))
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(content)

    def _send_error(self, code, message):
        body = f'{code} {message}'.encode()
        self.send_response(code)
        self.send_header('Content-Type', 'text/plain')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print(f'[{self.address_string()}] {fmt % args}')


if __name__ == '__main__':
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('', PORT), GameHandler) as httpd:
        print(f'Jok — http://visioprof.fr:{PORT}')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nServeur arrêté.')
