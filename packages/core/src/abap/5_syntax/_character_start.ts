import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {INode} from "../nodes/_inode";
import {CharacterType, DateType, NumericType, PackedType, StructureType, TimeType, UTCLongType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IStructureComponent} from "../types/basic/structure_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";
import {FieldLength} from "./expressions/field_length";
import {TypeUtils} from "./_type_utils";
import {isFullLength, numericByteLength} from "./expressions/_substring";

/** The components which take up space in the structure: the name of a group, "INCLUDE TYPE ... AS name",
 * is left out, the fields of the group are components of their own */
export function columns(structure: StructureType): IStructureComponent[] {
  return structure.getComponents().filter(c => c.asInclude !== true);
}

/** The types of the columns as they are laid out: the components of an INCLUDE TYPE or INCLUDE STRUCTURE
 * are aligned like a substructure, so each include is one structure here */
export function layoutColumns(structure: StructureType): AbstractType[] {
  const all = columns(structure);
  const ret: AbstractType[] = [];
  let i = 0;
  while (i < all.length) {
    const include = all[i].includes?.[0];
    if (include === undefined) {
      ret.push(all[i].type);
      i++;
      continue;
    }
    const group: IStructureComponent[] = [];
    while (i < all.length && all[i].includes?.[0] === include) {
      group.push({...all[i], includes: all[i].includes!.slice(1)});
      i++;
    }
    ret.push(new StructureType(group));
  }
  return ret;
}

/** The length of the character-like initial part of a flat structure which also has other components:
 * the fields of type c, n, d and t in front of the first other one. A single field of type c, and an
 * offset or length, can access this part. Returns undefined for a purely character-like structure,
 * for a deep one and for one with void or unknown components */
export function characterStartLength(structure: StructureType): number | undefined {
  if (structure.containsVoid() || TypeUtils.isDeep(structure)) {
    return undefined;
  }
  const start = initialPart(structure);
  return start.complete ? undefined : start.length;
}

/** The total length of a purely character-like structure, of type c, n, d and t components only,
 * otherwise undefined */
export function characterLikeLength(structure: StructureType): number | undefined {
  const start = initialPart(structure);
  return start.complete ? start.length : undefined;
}

/** The type of an offset or length on a structure with a character-like initial part, or on a purely
 * character-like one: a character field inside that part, a static offset or length which leaves it is a
 * syntax error. An offset or length that takes the whole of a purely character-like structure, "struct(8)"
 * with 8 characters, stands for the structure itself. The type is void if the structure has void or unknown
 * components, its length is not known then. Returns undefined for every other type, and for the length "*"
 * and 0. The offset and the length are checked in separate calls, "node" is the one of the call and "chain"
 * holds the nodes around both of them */
export function characterStartSubstring(
  context: AbstractType | undefined,
  offset: number | undefined,
  length: number | undefined,
  node: INode,
  chain: readonly INode[],
  input: SyntaxInput): AbstractType | undefined {

  if (!(context instanceof StructureType) || length === 0 || isFullLength(node)) {
    return undefined;
  } else if (context.containsVoid() || context.containsUnknown()) {
    return VoidType.get(CheckSyntaxKey);
  }
  const total = characterLikeLength(context);
  const start = total ?? characterStartLength(context);
  if (start === undefined || start === 0) {
    return undefined;
  }

  const error = (what: string) => {
    const message = total === undefined
      ? `${what} exceeds the character-like initial part of length ${start} of the structure`
      : `${what} is outside of the structure of length ${start}`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  };

  if (node.get() instanceof Expressions.FieldOffset) {
    const lengthNode = chain.find(c => c.get() instanceof Expressions.FieldLength);
    if (offset === undefined) {
      // the offset is a variable, a static length still has to fit
      const fixed = lengthNode instanceof ExpressionNode ? FieldLength.value(lengthNode, input) : undefined;
      if (fixed !== undefined && fixed > start) {
        return error("Length " + fixed);
      }
      return new CharacterType(start);
    } else if (offset < 0 && !(lengthNode && isFullLength(lengthNode))) {
      // a negative number, only parsed for the source of ASSIGN, does not make the rest longer, as it does for a field
      return new CharacterType(start);
    } else if (offset < 0 || offset >= start || (offset > 0 && lengthNode === undefined && total === undefined)) {
      // without a length, a static offset takes the length of the whole structure
      return error("Offset " + offset);
    } else if (offset === 0 && total !== undefined) {
      return context;
    }
    // the length is then checked against the rest of the initial part
    return new CharacterType(start - offset);
  }

  // a length without offset, after an offset the context is not the structure any more
  if (length === undefined || length < 0) {
    return new CharacterType(start);
  } else if (length === total) {
    return context;
  }
  return length <= start ? new CharacterType(length) : error("Length " + length);
}

function initialPart(structure: StructureType): {length: number, complete: boolean} {
  let length = 0;
  for (const type of layoutColumns(structure)) {
    if (type instanceof CharacterType || type instanceof NumericType) {
      length += type.getLength();
    } else if (type instanceof DateType) {
      length += 8;
    } else if (type instanceof TimeType) {
      length += 6;
    } else if (type instanceof StructureType && (length * 2) % alignment(type) === 0) {
      // otherwise there is a gap in front of the substructure, which ends the initial part
      const sub = initialPart(type);
      length += sub.length;
      if (sub.complete === false) {
        return {length, complete: false};
      }
    } else {
      return {length, complete: false};
    }
  }
  return {length, complete: true};
}

/** the alignment in bytes of a field or structure in a Unicode system, a character takes two bytes */
export function alignment(type: AbstractType): number {
  if (type instanceof StructureType) {
    return Math.max(1, ...columns(type).map(c => alignment(c.type)));
  } else if (type instanceof CharacterType || type instanceof NumericType
      || type instanceof DateType || type instanceof TimeType) {
    return 2;
  } else if (type instanceof UTCLongType) {
    return 8;
  } else if (type instanceof PackedType) {
    return 1;
  }
  // the other elementary numeric types are aligned to their size
  return numericByteLength(type) ?? 1;
}
