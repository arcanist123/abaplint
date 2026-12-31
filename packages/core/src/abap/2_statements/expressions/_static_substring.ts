import {FieldLength, FieldOffset} from ".";

// where only a number or a constant is expected as the offset or length, no dereferenced data reference is parsed

export function staticOffset(): FieldOffset {
  return new FieldOffset({dereference: false});
}

export function staticLength(): FieldLength {
  return new FieldLength({dereference: false});
}
