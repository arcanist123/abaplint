import {ExpressionNode} from "../../nodes";
import {INode} from "../../nodes/_inode";
import * as Expressions from "../../2_statements/expressions";
import {Dash} from "../../1_lexer/tokens";
import {CGenericType, CharacterType, CLikeType, CSequenceType, DateType, DecFloat16Type, DecFloat34Type, DecFloatType,
  FloatingPointType, FloatType, HexType, Integer8Type, IntegerType, NumericType, PackedType, SimpleType, StructureType,
  TimeType, UTCLongType, VoidType, XGenericType, XSequenceType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {IdentifierMeta} from "../../types/_typed_identifier";
import {characterStartSubstring} from "../_character_start";
import {constantNumber, findConstant, isNegativeConstant, signedConstantNumber} from "../_constant_operand";
import {CheckSyntaxKey, SubstringRange, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {FieldOffset} from "./field_offset";
import {FieldLength} from "./field_length";

const UTCLONG_BYTE_LENGTH = 8;

// Runs the syntax of an offset, "+2", or a length, "(3)", of the chain, and gives the type of the substring.
// Directly after some field symbols the type is kept, see keepsTypeOfFieldSymbol, except for the length 0.
// "whole" is the type of the field in front of the offset and length, "context" already has the offset applied
export function offsetLengthType(context: AbstractType | undefined, node: ExpressionNode, chain: readonly INode[],
                                 input: SyntaxInput, whole = context): AbstractType | undefined {
  const index = chain.indexOf(node);
  if (node.get() instanceof Expressions.FieldOffset) {
    const offset = FieldOffset.runSyntax(node, input);
    return isUnbounded(node, input) || keepsTypeOfFieldSymbol(context, whole, chain, index, input)
      ? context
      : rangeSubstring(context, whole, offset, undefined, node, chain, input)
        ?? substringType(context, offset, undefined, node, chain, input);
  }
  const length = FieldLength.runSyntax(node, input);
  return isUnbounded(node, input) || (length !== 0 && keepsTypeOfFieldSymbol(context, whole, chain, index, input))
    ? context
    : rangeSubstring(context, whole, undefined, length, node, chain, input)
      ?? substringType(context, undefined, length, node, chain, input);
}

// The offset or length of the source of ASSIGN with RANGE, the substring can leave the field, but not the data object behind
// RANGE. Only numbers are compared with its limits, a variable or a constant is left to the runtime. Without RANGE the same
// applies to a formal parameter, its limits are not known, and to a constant as the offset or length. Returns undefined if the
// usual checks apply: without "substringRange", for structures, for an offset without a length, and for the length "*" behind an
// offset, it is the rest of the field. Numbers and utclong are checked by numberSubstring
function rangeSubstring(context: AbstractType | undefined, whole: AbstractType | undefined, offset: number | undefined,
                        length: number | undefined, node: ExpressionNode, chain: readonly INode[],
                        input: SyntaxInput): AbstractType | undefined {
  if (numberLength(context) !== undefined) {
    return numberSubstring(context, offset, length, node, chain, input);
  }
  const range = input.substringRange;
  const lengthNode = chain.find(c => c.get() instanceof Expressions.FieldLength);
  const isNegative = chain.some(isNegativeNumber);
  if (range === undefined || isLoose(node, input) === false
      || (whole instanceof StructureType && isNegative === false)
      || lengthNode === undefined || isFullLength(lengthNode)
      || !(context instanceof CharacterType || context instanceof NumericType || context instanceof DateType
        || context instanceof TimeType || context instanceof HexType || context instanceof StructureType)) {
    return undefined;
  }
  if (node === lengthNode && leavesRange(range, context, chain)) {
    const message = "The offset and length are outside of the data object behind RANGE";
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  } else if (whole instanceof StructureType) {
    return undefined;
  }
  const outside: SyntaxInput = {...input, issues: []};
  const type = substringType(context, offset, length, node, chain, outside);
  if (outside.issues.length === 0) {
    return type;
  }
  range.outside = true;
  // the length behind the offset is still to be checked, it needs the type of the field
  return node === lengthNode && length !== undefined ? partType(context, length, length + 1) : context;
}

// A numeric field or utclong as the source of ASSIGN has no substrings, but a memory area next to it that is long enough for the
// same type can be assigned. With a variable as the offset or length that is only known at runtime. With numbers and constants
// the length has to be the one of the field, and the offset a multiple of it. The limits of RANGE are the ones of rangeSubstring.
// Two numbers, "i+4(4)", stay inside of the field, if its limits are known. Returns undefined if the usual checks apply
function numberSubstring(context: AbstractType | undefined, offset: number | undefined, length: number | undefined,
                         node: ExpressionNode, chain: readonly INode[], input: SyntaxInput): AbstractType | undefined {
  const fieldLength = numberLength(context);
  const range = input.substringRange ?? (chain.some(isNegativeNumber) ? {} : undefined);
  if (range === undefined || context === undefined || fieldLength === undefined || isLoose(node, input) === false
      || takesWholeNumber(fieldLength, chain, input)) {
    return undefined;
  } else if (node.get() instanceof Expressions.FieldLength && leavesRange(range, context, chain)) {
    const message = "The offset and length are outside of the data object behind RANGE";
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  }
  const whole: SyntaxInput = {...input, issues: []};
  substringType(context, offset, length, node, chain, whole);
  if (whole.issues.length === 0 || isNextToNumber(fieldLength, chain, input) === false) {
    return undefined;
  }
  range.outside = true;
  return context;
}

function takesWholeNumber(fieldLength: number, chain: readonly INode[], input: SyntaxInput): boolean {
  return chain.every(c => !(c instanceof ExpressionNode)
    || (c.get() instanceof Expressions.FieldOffset ? staticOffsetOrLength(c, input) === 0
      : !(c.get() instanceof Expressions.FieldLength) || isFullLength(c) || staticOffsetOrLength(c, input) === fieldLength));
}

function isNextToNumber(fieldLength: number, chain: readonly INode[], input: SyntaxInput): boolean {
  const offsetNode = chain.find(c => c.get() instanceof Expressions.FieldOffset);
  const lengthNode = chain.find(c => c.get() instanceof Expressions.FieldLength);
  const offset = offsetNode instanceof ExpressionNode ? staticOffsetOrLength(offsetNode, input) : 0;
  if (lengthNode === undefined && isPartOfFieldSymbol(chain) === false) {
    return false;
  } else if (offset === undefined) {
    return true;
  } else if (lengthNode && isFullLength(lengthNode)) {
    return false;
  }
  const length = lengthNode instanceof ExpressionNode ? staticOffsetOrLength(lengthNode, input) : fieldLength;
  // the offset is expected to be taken as a number of 32 bits without a sign, for a packed number with 3 bytes -4 is a multiple
  return length === undefined || (length === fieldLength && (offset < 0 ? offset + 2 ** 32 : offset) % fieldLength === 0);
}

/** the value of a number or a constant as the offset or length, also a negative one, undefined for a variable and "*" */
export function staticOffsetOrLength(node: ExpressionNode, input: SyntaxInput): number | undefined {
  const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
  if (field) {
    return signedConstantNumber(field, input);
  }
  return node.get() instanceof Expressions.FieldOffset ? FieldOffset.value(node, input) : FieldLength.value(node, input);
}

/** the length in bytes of a numeric field or utclong, undefined for every other type */
export function numberLength(type: AbstractType | undefined): number | undefined {
  return type instanceof UTCLongType ? UTCLONG_BYTE_LENGTH : numericByteLength(type);
}

/** a number with a minus as the offset or length, which is only parsed for the source of ASSIGN, the target of WRITE TO and
 * the name in SUBMIT */
export function isNegativeNumber(node: INode): boolean {
  return node instanceof ExpressionNode
    && ((node.get() instanceof Expressions.FieldOffset && FieldOffset.isNegativeNumber(node))
      || (node.get() instanceof Expressions.FieldLength && FieldLength.isNegativeNumber(node)));
}

/** a number with a minus, "c+-4(1)", or a constant with a negative value, "c+neg(1)", as the offset or length */
export function isNegativeOffsetOrLength(node: INode, input: SyntaxInput): boolean {
  if (!(node instanceof ExpressionNode)) {
    return false;
  }
  const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
  return field !== undefined ? isNegativeConstant(field, input) : isNegativeNumber(node);
}

/** reports a negative number as the offset or length in a place where only a positive one is expected to be possible */
export function reportNegativeNumber(negative: ExpressionNode, input: SyntaxInput): void {
  const message = `The negative offset or length "${negative.concatTokens()}" is not possible here`;
  input.issues.push(syntaxIssue(input, negative.getFirstToken(), message));
}

// Nothing is compared if the length is a name. The offset, the length and the sum of both each have to be inside, also the
// length by itself: with b behind a of four characters each, "f-b+-4(5) RANGE f" is outside
function leavesRange(range: SubstringRange, context: AbstractType, chain: readonly INode[]): boolean {
  // the number in "+4", "+-4" and "(1)", undefined for a name
  const [offset, length] = [/^\+(-?\d+)$/, /^\((-?\d+)\)$/].map(pattern => {
    const found = chain.map(c => c instanceof ExpressionNode ? c.concatTokens().match(pattern) : null).find(m => m !== null);
    return found ? parseInt(found[1], 10) : undefined;
  });
  if (length === undefined) {
    return false;
  }
  // for a number that is a component of a structure, the limits are also expected to be compared in characters
  const size = context instanceof HexType || range.isNumber ? 1 : 2;
  const {bytes = Infinity, bytesBefore = Infinity} = range;
  return [offset ?? 0, length, (offset ?? 0) + length].some(n => n * size > bytes || -n * size > bytesBefore);
}

// An offset behind the field with a negative number as the length, "c4+5(-1)", only the sum of both is compared with the field
function endsInside(offset: number, fieldLength: number, chain: readonly INode[], input: SyntaxInput): boolean {
  const lengthNode = chain.find(c => c.get() instanceof Expressions.FieldLength);
  return lengthNode instanceof ExpressionNode && FieldLength.isNegativeNumber(lengthNode)
    && offset + FieldLength.value(lengthNode, input)! <= fieldLength;
}

// The type of a substring with a static offset or length, used for reading and writing positions.
// A negative number, which only gets here for the source of ASSIGN, makes the rest of the field behind the offset longer.
// On a character or byte field of fixed length the substring must lie inside the field, else it is
// a syntax error, unless the offset or length is a variable: then the bounds are left to the runtime.
// Other types, a dynamic offset or length and "*" (undefined) are left alone.
// A static length of 0 is a syntax error on a field of fixed length, also on a generically typed one,
// while a string, an xstring and the types "any" and "data" take it. See also allowEmptySubstring.
// The offset is applied first, so the length is compared to what remains after the offset.
// "chain" holds the nodes of the surrounding chain, including both the offset and the length.
// A substring of a date, time or numeric text field has type n, and the same bounds apply to it, except
// to a generic "n", which has no fixed length.
// An offset or length on a numeric field (i, int8, p, f, decfloat) is a syntax error, unless the access
// takes the whole field: the offset 0, the length "*" and the length of the field in bytes are accepted.
// A time stamp of type utclong has no substrings either, only the offset 0, the length "*" and the
// length 8, which take the whole field of 8 bytes, are accepted.
export function substringType(
  context: AbstractType | undefined,
  offset: number | undefined,
  length: number | undefined,
  node: INode,
  chain: readonly INode[],
  input: SyntaxInput): AbstractType | undefined {
  const characterStart = characterStartSubstring(context, offset, length, node, chain, input);
  if (characterStart !== undefined) {
    return characterStart;
  }

  const numericName = numericTypeName(context);
  if (numericName !== undefined) {
    // the offset and the length are checked in separate calls, so each has to take the whole field
    if (offset === 0 || isFullLength(node) || (length !== undefined && length === numericByteLength(context))) {
      return context;
    }
    const message = `Field type "${numericName}" does not permit substrings to be accessed`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  }

  if (context instanceof UTCLongType) {
    if (offset === 0 || isFullLength(node) || length === UTCLONG_BYTE_LENGTH) {
      return context;
    }
    const message = `Field type "utclong" does not permit substrings to be accessed`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  }

  if (length === 0 && isLoose(node, input) === false && excludesEmptySubstring(context)) {
    const message = "Substring length must be greater than 0";
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  }

  if (context instanceof DateType || context instanceof TimeType || context instanceof NumericType) {
    if (context.isGeneric()) {
      return length !== undefined && length > 0 ? new NumericType(length) : context;
    }
  } else if (!(context instanceof CharacterType) && !(context instanceof HexType)) {
    return context;
  }
  const fieldLength = context instanceof DateType ? 8 : context instanceof TimeType ? 6 : context.getLength();

  if (offset !== undefined && offset < 0) {
    return partType(context, fieldLength - offset, fieldLength);
  } else if (offset !== undefined && offset > 0) {
    if (offset >= fieldLength) {
      if (hasVariablePart(chain, input) || endsInside(offset, fieldLength, chain, input)) {
        return context;
      }
      const message = `Offset ${offset} is outside the field of length ${fieldLength}`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    return partType(context, fieldLength - offset, fieldLength);
  }

  if (length !== undefined && length > 0) {
    if (length > fieldLength) {
      if (hasVariablePart(chain, input)) {
        return context;
      }
      const message = `Length ${length} exceeds the remaining length ${fieldLength} of the field`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    return partType(context, length, fieldLength);
  }

  return context;
}

// The source of ASSIGN can have a substring length of 0, and an offset or length outside of the field behind a field symbol
// or a component of it, "<fs>-comp(5)".
// With RANGE behind ASSIGN, "range" has the limits to use instead of the ones of the field.
// Returns the input to check such an operand with, an operand nested in it, eg. a method argument, is checked as usual
export function allowLooseSubstring(input: SyntaxInput, operand: ExpressionNode, range?: SubstringRange): SyntaxInput {
  const chain = operand.findDirectExpression(Expressions.FieldChain) || operand.findDirectExpression(Expressions.AttributeChain);
  return {...input, looseSubstring: chain, substringRange: range};
}

// The target of WRITE TO and the name in SUBMIT (name) can have any offset and length, as far as known they are only compared
// with the field at runtime. The operand keeps the type of the whole field. "chain" is the target or field chain with the
// offset and length. Returns the input to check it with, an operand nested in it is checked as usual
export function ignoreSubstringBounds(input: SyntaxInput, chain: ExpressionNode): SyntaxInput {
  return {...input, unboundedSubstring: chain};
}

function isUnbounded(offsetOrLength: INode, input: SyntaxInput): boolean {
  return input.unboundedSubstring?.getChildren().includes(offsetOrLength) === true;
}

function isLoose(offsetOrLength: INode, input: SyntaxInput): boolean {
  return input.looseSubstring?.getChildren().includes(offsetOrLength) === true;
}

function excludesEmptySubstring(context: AbstractType | undefined): boolean {
  return context instanceof CharacterType || context instanceof NumericType
    || context instanceof DateType || context instanceof TimeType || context instanceof HexType
    || context instanceof StructureType || context instanceof CGenericType || context instanceof XGenericType
    || context instanceof CLikeType || context instanceof CSequenceType || context instanceof XSequenceType
    || context instanceof SimpleType;
}

// true if the offset or the length is given by a variable, a constant counts as static. In the source of ASSIGN a constant with
// a value that is negative or not known counts as a variable, as the area can start in front of the field, "c4+neg(8)"
function hasVariablePart(chain: readonly INode[], input: SyntaxInput): boolean {
  return chain.some(node => {
    if (!(node instanceof ExpressionNode)
        || !(node.get() instanceof Expressions.FieldOffset || node.get() instanceof Expressions.FieldLength)) {
      return false;
    }
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    return field !== undefined
      && (isLoose(node, input) ? constantNumber(field, input) : findConstant(field, input)) === undefined;
  });
}

// the internal type code the ABAP syntax check names: I, b (INT1), s (INT2), 8, P, F, a (decfloat16), e (decfloat34)
function numericTypeName(context: AbstractType | undefined): string | undefined {
  if (context instanceof IntegerType) {
    const bytes = context.getBytes();
    return bytes === 1 ? "b" : bytes === 2 ? "s" : "I";
  } else if (context instanceof Integer8Type) {
    return "8";
  } else if (context instanceof PackedType) {
    return "P";
  } else if (context instanceof FloatType || context instanceof FloatingPointType) {
    return "F";
  } else if (context instanceof DecFloat16Type) {
    return "a";
  } else if (context instanceof DecFloat34Type) {
    return "e";
  } else if (context instanceof DecFloatType) {
    return "DECFLOAT";
  }
  return undefined;
}

// true for the length "*", a variable length is also undefined as a number
export function isFullLength(node: INode): boolean {
  return node instanceof ExpressionNode && node.get() instanceof Expressions.FieldLength && FieldLength.isFull(node);
}

// undefined if not known, eg. for the generic type decfloat
export function numericByteLength(context: AbstractType | undefined): number | undefined {
  if (context instanceof IntegerType) {
    return context.getBytes();
  } else if (context instanceof PackedType) {
    return context.getLength();
  } else if (context instanceof FloatingPointType) {
    // dictionary types, a decfloat34 one has the length 34, "FLTP" and decfloat16 have 16
    return context.getLength() === 34 ? 16 : 8;
  } else if (context instanceof Integer8Type || context instanceof FloatType || context instanceof DecFloat16Type) {
    return 8;
  } else if (context instanceof DecFloat34Type) {
    return 16;
  }
  return undefined;
}

// a substring of the given length, of a numeric text, date or time field it has type n,
// the whole field, eg. "d+0(8)", is the field itself
export function partType(context: AbstractType, length: number, fieldLength: number): AbstractType {
  if (context instanceof CharacterType) {
    return new CharacterType(length);
  } else if (context instanceof HexType) {
    return new HexType(length);
  } else if (length === fieldLength) {
    return context;
  }
  return new NumericType(length);
}

// true if the bounds of the offset or length at "index" are not checked, as the length of the field is not known. That is the
// case directly after a field symbol typed "c", "n", "x" or "p" without a length: it is generic, but its type is represented
// with a fixed length. The bounds are also not checked for the operands of allowLooseSubstring. A structure, a number and
// utclong are always checked, except for the generic "p"
function keepsTypeOfFieldSymbol(context: AbstractType | undefined, whole: AbstractType | undefined, children: readonly INode[],
                                index: number, input: SyntaxInput): boolean {
  // after an offset the context is a character field, not the structure any more
  if (context instanceof UTCLongType || whole instanceof StructureType) {
    return false;
  }
  const symbol = children[0];
  if (!(symbol instanceof ExpressionNode)
      || !(symbol.get() instanceof Expressions.SourceFieldSymbol || symbol.get() instanceof Expressions.TargetFieldSymbol)) {
    return false;
  }
  const between = children.slice(1, index).filter(c => !(c.get() instanceof Expressions.FieldOffset));
  if (between.length === 0
      && input.scope.findVariable(symbol.concatTokens())?.getMeta().includes(IdentifierMeta.GenericLength) === true) {
    return true;
  }
  return isLoose(children[index], input)
    && numericTypeName(context) === undefined
    // the length "*" is the rest of the field, so there has to be one, "<fs>+4(*)"
    && !(children[index].get() instanceof Expressions.FieldOffset && children.some(isFullLength))
    && between.every(isComponentAccess);
}

/** "<fs>" or "<fs>-comp", also with an offset and length, but not what a reference in it points to */
export function isPartOfFieldSymbol(chain: readonly INode[]): boolean {
  return chain[0]?.get() instanceof Expressions.SourceFieldSymbol && chain.slice(1).every(c => isComponentAccess(c)
    || c.get() instanceof Expressions.FieldOffset || c.get() instanceof Expressions.FieldLength);
}

// "-comp", but not "->attr", "->*" or a table expression, the memory area behind these is not the one of the field symbol
function isComponentAccess(node: INode): boolean {
  return node.get() instanceof Dash || node.get() instanceof Expressions.ComponentName;
}
