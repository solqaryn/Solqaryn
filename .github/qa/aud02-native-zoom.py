#!/usr/bin/env python3
"""Send native X11 keyboard input to currently focused Chromium; no DOM or CDP zoom."""
import ctypes as C, sys, time, os
assert os.environ.get('CI')=='true' and os.environ.get('GITHUB_REPOSITORY')=='solqaryn/Solqaryn' and os.environ.get('GITHUB_REF')=='refs/heads/qa'
steps=int(sys.argv[1]);assert steps==5
x=C.CDLL('libX11.so.6');t=C.CDLL('libXtst.so.6')
x.XOpenDisplay.argtypes=[C.c_char_p];x.XOpenDisplay.restype=C.c_void_p
x.XStringToKeysym.argtypes=[C.c_char_p];x.XStringToKeysym.restype=C.c_ulong
x.XKeysymToKeycode.argtypes=[C.c_void_p,C.c_ulong];x.XKeysymToKeycode.restype=C.c_ubyte
x.XGetInputFocus.argtypes=[C.c_void_p,C.POINTER(C.c_ulong),C.POINTER(C.c_int)]
x.XFlush.argtypes=[C.c_void_p];x.XCloseDisplay.argtypes=[C.c_void_p]
t.XTestFakeKeyEvent.argtypes=[C.c_void_p,C.c_uint,C.c_int,C.c_ulong]
d=x.XOpenDisplay(None);assert d
focus=C.c_ulong();revert=C.c_int();x.XGetInputFocus(d,C.byref(focus),C.byref(revert));assert focus.value not in (0,1), 'Chromium no tiene foco X11'
def key(n,down):
    code=x.XKeysymToKeycode(d,x.XStringToKeysym(n.encode()));assert code
    assert t.XTestFakeKeyEvent(d,code,int(down),0)
    x.XFlush(d)
def chord(n):
    key('Control_L',True);key(n,True);key(n,False);key('Control_L',False);time.sleep(.35)
# Reset through browser UI then use five standard Chrome increments: 110,125,150,175,200.
chord('0')
for _ in range(steps): chord('equal')
x.XCloseDisplay(d)
