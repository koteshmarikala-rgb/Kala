"""Puts a box for content credentials (C2PA) at the front of an MP4, the way AI tools and some editors do. The box holds only filler, for testing."""
import struct, sys
b = bytearray(open(sys.argv[1], 'rb').read())
box = bytes.fromhex('d8fec3d61b0e483c92975828877ec481') + b'\0\0\0\0manifest\0' + bytes(8) + bytes(5834)
box = struct.pack('>I', len(box) + 8) + b'uuid' + box
def fix(a, z):  # Every position in the file moves along by the size of the box.
    while a + 8 <= z:
        n, t = struct.unpack('>I4s', b[a:a + 8])
        if t in (b'moov', b'trak', b'mdia', b'minf', b'stbl'): fix(a + 8, a + n)
        if t == b'stco':
            for i in range(struct.unpack('>I', b[a + 12:a + 16])[0]):
                p = a + 16 + 4 * i; b[p:p + 4] = struct.pack('>I', struct.unpack('>I', b[p:p + 4])[0] + len(box))
        a += n or z
fix(0, len(b))
first = struct.unpack('>I', b[:4])[0]
open(sys.argv[2], 'wb').write(b[:first] + box + b[first:])
