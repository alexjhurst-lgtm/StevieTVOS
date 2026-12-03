(function () {
  'use strict';
  // Parse only the bounded JPEG APP1 TIFF directory. Never interpret GPS or other tags.
  function captureDate(bytes) {
    var size = bytes.length;
    if (size < 12 || bytes[0] !== 255 || bytes[1] !== 216) return null;
    var offset = 2;
    while (offset + 4 < size && bytes[offset] === 255) {
      var marker = bytes[offset + 1], length = bytes[offset + 2] * 256 + bytes[offset + 3];
      if (marker === 218 || marker === 217 || length < 2 || offset + 2 + length > size) break;
      if (marker === 225 && bytes[offset + 4] === 69 && bytes[offset + 5] === 120 &&
        bytes[offset + 6] === 105 && bytes[offset + 7] === 102 && !bytes[offset + 8] && !bytes[offset + 9]) {
        var parsed = tiff(bytes, offset + 10, offset + length + 2);
        if (parsed !== null) return parsed;
      }
      offset += length + 2;
    }
    return null;
  }
  function tiff(bytes, start, end) {
    if (start + 8 > end) return null;
    var little = bytes[start] === 73 && bytes[start + 1] === 73;
    if (!little && (bytes[start] !== 77 || bytes[start + 1] !== 77)) return null;
    function read(at, length) {
      if (at < start || at + length > end) return -1;
      var value = 0, i;
      for (i = 0; i < length; i += 1) value = value * 256 + bytes[at + (little ? length - i - 1 : i)];
      return value;
    }
    function entry(directory, tag) {
      var count = read(directory, 2), i;
      if (count < 0 || count > 256) return -1;
      for (i = 0; i < count; i += 1) {
        var at = directory + 2 + i * 12;
        if (read(at, 2) === tag) return at;
      }
      return -1;
    }
    if (read(start + 2, 2) !== 42) return null;
    var rootOffset = read(start + 4, 4);
    if (rootOffset < 8) return null;
    var pointer = entry(start + rootOffset, 34665);
    if (pointer < 0 || read(pointer + 2, 2) !== 4 || read(pointer + 4, 4) !== 1) return null;
    var directory = read(pointer + 8, 4);
    if (directory < 8) return null;
    var dateEntry = entry(start + directory, 36867);
    if (dateEntry < 0 || read(dateEntry + 2, 2) !== 2 || read(dateEntry + 4, 4) !== 20) return null;
    var relative = read(dateEntry + 8, 4), text = '', index;
    if (relative < 8 || start + relative + 20 > end) return null;
    for (index = 0; index < 19; index += 1) text += String.fromCharCode(bytes[start + relative + index]);
    var parts = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text);
    if (!parts) return null;
    var date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]),
      Number(parts[4]), Number(parts[5]), Number(parts[6]));
    return date.getFullYear() === Number(parts[1]) && date.getMonth() === Number(parts[2]) - 1 &&
      date.getDate() === Number(parts[3]) && date.getHours() === Number(parts[4]) &&
      date.getMinutes() === Number(parts[5]) && date.getSeconds() === Number(parts[6]) ? date.getTime() : null;
  }
  function read(file) {
    if (file.type !== 'image/jpeg') return Promise.resolve(null);
    return new Promise(function (resolve) {
      var reader = new window.FileReader();
      reader.onerror = reader.onabort = function () { resolve(null); };
      reader.onload = function () { resolve(captureDate(new window.Uint8Array(reader.result))); };
      reader.readAsArrayBuffer(file.slice(0, 65536));
    });
  }
  Stevie.photoDate = {read: read, captureDate: captureDate};
}());
