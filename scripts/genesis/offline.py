"""Deny IPv4 and IPv6 socket creation for Linux local-only benchmarks."""

import ctypes
import ctypes.util
import errno
import socket
import sys


class ArgCompare(ctypes.Structure):
    _fields_ = [
        ("arg", ctypes.c_uint),
        ("op", ctypes.c_uint),
        ("datum_a", ctypes.c_uint64),
        ("datum_b", ctypes.c_uint64),
    ]


def deny_network():
    if sys.platform != "linux":
        raise RuntimeError("This offline benchmark requires the Linux socket sandbox")
    library = ctypes.util.find_library("seccomp")
    if not library:
        raise RuntimeError(
            "Install the operating system libseccomp library before benchmarking"
        )
    seccomp = ctypes.CDLL(library, use_errno=True)
    seccomp.seccomp_init.argtypes = [ctypes.c_uint32]
    seccomp.seccomp_init.restype = ctypes.c_void_p
    seccomp.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    seccomp.seccomp_syscall_resolve_name.restype = ctypes.c_int
    seccomp.seccomp_rule_add_array.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint32,
        ctypes.c_int,
        ctypes.c_uint,
        ctypes.POINTER(ArgCompare),
    ]
    seccomp.seccomp_load.argtypes = [ctypes.c_void_p]
    seccomp.seccomp_release.argtypes = [ctypes.c_void_p]
    context = seccomp.seccomp_init(0x7FFF0000)  # SCMP_ACT_ALLOW
    if not context:
        raise RuntimeError("Could not create the offline sandbox")
    try:
        syscall = seccomp.seccomp_syscall_resolve_name(b"socket")
        if syscall < 0:
            raise RuntimeError("Socket syscall was not found")
        for family in (socket.AF_INET, socket.AF_INET6):
            comparison = ArgCompare(0, 4, family, 0)  # SCMP_CMP_EQ on socket family
            if (
                seccomp.seccomp_rule_add_array(
                    context,
                    0x00050000 | errno.EPERM,
                    syscall,
                    1,
                    ctypes.byref(comparison),
                )
                != 0
            ):
                raise RuntimeError("Could not install the network-denial rule")
        if seccomp.seccomp_load(context) != 0:
            raise RuntimeError("Could not activate the offline sandbox")
    finally:
        seccomp.seccomp_release(context)
    for family in (socket.AF_INET, socket.AF_INET6):
        try:
            connection = socket.socket(family, socket.SOCK_STREAM)
        except PermissionError:
            continue
        connection.close()
        raise RuntimeError("Network-denial verification failed")
