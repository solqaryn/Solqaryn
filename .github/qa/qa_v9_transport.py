"""Bounded QA HTTP transport; no retries of sent mutations."""
import http.client
import ssl
import time
import urllib.error
import urllib.request

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
class ConnectBeforeSend(http.client.HTTPSConnection):
    # Retry only TCP/TLS setup; no application request has been sent yet.
    # Never retry a response failure or a mutation whose outcome is uncertain.
    def connect(self):
        for attempt in range(1, 4):
            try:
                super().connect()
                return
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, TimeoutError, ssl.SSLEOFError):
                # HTTPConnection.close() also resets its HTTP request state.
                # Only discard the failed socket, preserving the in-flight
                # headers until the first successful TCP/TLS connection.
                sock, self.sock = self.sock, None
                if sock is not None:
                    sock.close()
                if attempt == 3:
                    raise
                print(f"QA_V9_API_TLS_CONNECT_RETRY={attempt}", flush=True)
                time.sleep(2 ** attempt)

class ConnectHandler(urllib.request.HTTPSHandler):
    def https_open(self, req):
        return self.do_open(ConnectBeforeSend, req, context=self._context)

opener = urllib.request.build_opener(NoRedirect(), ConnectHandler())

def request_open(req, timeout):
    # Pace the real QA probe. A successful HTTP response, including a rejection,
    # is never retried. Safe read transport failures may be attempted again.
    # Writes use only the pre-send connect recovery above.
    attempts = 3 if req.get_method() == "GET" else 1
    for attempt in range(1, attempts + 1):
        time.sleep(0.25)
        try:
            return opener.open(req, timeout=timeout)
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, ConnectionResetError, TimeoutError, http.client.RemoteDisconnected):
            if attempt == attempts:
                raise
            print(f"QA_V9_API_READ_TRANSPORT_RETRY={attempt}", flush=True)
            time.sleep(2 ** attempt)


def self_test():
    from unittest.mock import Mock, patch
    sock = Mock()
    connection = ConnectBeforeSend("example.invalid")
    connection.putrequest("PUT", "/")
    connection.sock = sock
    with patch.object(http.client.HTTPSConnection, "connect",
                      side_effect=[ConnectionResetError(104, "test reset"), None]) as connect, patch("time.sleep"):
        connection.connect()
        assert connect.call_count == 2 and sock.close.call_count == 1
        # A full HTTPConnection.close() would reset the state and fail here.
        connection.putheader("X-Test", "local-only")
    connection.close()
    request = urllib.request.Request("https://example.invalid/", data=b"local", method="PUT")
    with patch.object(opener, "open", side_effect=urllib.error.URLError("test")) as send, patch("time.sleep"):
        try:
            request_open(request, 1)
        except urllib.error.URLError:
            pass
        else:
            raise AssertionError("Uncertain write was accepted")
        assert send.call_count == 1
    request = urllib.request.Request("https://example.invalid/", method="GET")
    with patch.object(opener, "open", side_effect=[urllib.error.URLError("test"), "response"]) as send, patch("time.sleep"):
        assert request_open(request, 1) == "response" and send.call_count == 2
    print("QA_V9_TRANSPORT_SELF_TEST=PASS", flush=True)

if __name__ == "__main__":
    import sys
    if sys.argv[1:] != ["self-test"]:
        raise SystemExit("Offline self-test only")
    self_test()
