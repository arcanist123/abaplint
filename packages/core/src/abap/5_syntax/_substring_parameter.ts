import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataType, DateType, HexType, NGenericType, NumericType,
  SimpleType, StringType, StructureType, TableType, TimeType, UnknownType, VoidType, XGenericType, XSequenceType,
  XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IdentifierMeta} from "../types/_typed_identifier";
import {characterLikeLength, characterStartLength} from "./_character_start";
import {isConstantOperand} from "./_constant_operand";
import {withoutParentheses} from "./_parenthesized_operand";
import {SyntaxInput} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";
import {FieldChain} from "./expressions/field_chain";
import {FieldLength} from "./expressions/field_length";
import {FieldOffset} from "./expressions/field_offset";
import {Target} from "./expressions/target";

/** a substring as actual parameter: the type of the whole field, and the length of the substring, undefined if it is only
 * known at runtime */
export type Substring = {field: AbstractType, length: number | undefined};

/** true if the actual parameter fits the typing of an IMPORTING parameter: a substring is compared as in isSubstringCompatible,
 * any other source by its type. Call after the syntax of the source has run, which gives the sourceType */
export function isSourceCompatible(source: ExpressionNode, sourceType: AbstractType | undefined,
                                   parameter: AbstractType | undefined, input: SyntaxInput): boolean {
  const chain = source.getChildren().length === 1 ? source.findDirectExpression(Expressions.FieldChain) : undefined;
  const substring = chain === undefined ? undefined : isSubstringCompatible(parameter, chain, input);
  return substring ?? new TypeUtils(input.scope).isAssignableStrict(sourceType, parameter, source);
}

/** The substring "txt+2(3)" passed to a parameter of a method, given as a Target or a FieldChain, has to have the type and the length
 * of the parameter, or fit its generic type. A substring whose length is only known at runtime, "txt+2(len)", fits every
 * length. Returns undefined if the node is the whole field, or if the type of the field is not c, n, d, t or x, or a
 * structure starting with such fields: then the type of the node decides. Call after the syntax of the node has run */
export function isSubstringCompatible(parameter: AbstractType | undefined, node: ExpressionNode,
                                      input: SyntaxInput): boolean | undefined {
  const substring = findSubstring(node, input);
  return substring === undefined ? undefined : fitsParameter(substring, parameter);
}

/** The substring a Target or a FieldChain stands for, undefined in the cases described at isSubstringCompatible. Constants and
 * field symbols are looked up, so call it in the scope of the statement, after the syntax of the node has run */
export function findSubstring(node: ExpressionNode, input: SyntaxInput): Substring | undefined {
  const type = node.get() instanceof Expressions.FieldChain ? FieldChain.fieldOfSubstring(node) : Target.fieldOfSubstring(node);
  const field = type instanceof TableType && type.isWithHeader() ? type.getRowType() : type;
  const fieldLength = lengthOf(field);
  if (field === undefined || (fieldLength === undefined && isGenericLength(field) === false)) {
    return undefined;
  }
  const {length, whole} = extentOf(node, field, fieldLength, input);
  return whole ? undefined : {field, length};
}

/** true for a substring of a field of fixed length whose own length is only known at runtime, "txt+1(len)" or "txt+off", so it
 * cannot be compared statically. The node is a Target, a FieldChain or a Source with nothing but a FieldChain. False for a part of a
 * string or of a generically typed field: there the type decides, also with a variable length. The same for a substring behind a
 * table expression, "tab[ 1 ]-a(len)", unless tableExpression is set.
 * False for a constant too, also if abaplint does not know its number, "txt+1(ref->two)".
 * Call it in the scope of the statement, after the syntax of the node has run */
export function hasRuntimeLength(node: ExpressionNode, input: SyntaxInput, options?: {tableExpression: boolean}): boolean {
  let chain: ExpressionNode | undefined = node;
  if (node.get() instanceof Expressions.Source || node.get() instanceof Expressions.SimpleSource4) {
    chain = node.getChildren().length === 1 ? node.findDirectExpression(Expressions.FieldChain) : undefined;
  }
  if (chain === undefined
      || (options?.tableExpression !== true && chain.findDirectExpression(Expressions.TableExpression) !== undefined)
      || hasGenericLength(chain, input)) {
    return false;
  }
  const substring = findSubstring(chain, input);
  if (substring === undefined || substring.length !== undefined || isGenericLength(substring.field)) {
    return false;
  }
  return hasVariableExtent(chain, input);
}

/** true if a variable decides on the length of the substring. The node is the parent of the offset and the length */
function hasVariableExtent(node: ExpressionNode, input: SyntaxInput): boolean {
  // without a length, or with "*", the length depends on the offset
  const length = node.findDirectExpression(Expressions.FieldLength);
  const decisive = length === undefined || FieldLength.isFull(length) ? node.findDirectExpression(Expressions.FieldOffset) : length;
  const field = decisive?.findDirectExpression(Expressions.SimpleFieldChain2);
  return field !== undefined && isConstantOperand(field, input) === false;
}

/** true if the source is a substring behind a component or an attribute of a method result, "get( )-comp(len)" or "get( )->attr+off",
 * whose length is only known at runtime: "=" and MOVE do not compare the types statically. False for a part of a string, and for a
 * chain that starts with NEW or CAST. Other positions, like the argument of CONV, "?=" and MOVE EXACT, do compare them, so this is
 * not part of hasRuntimeLength. The sourceType is the type of the source, call it after the syntax of the source has run */
export function isMethodResultOfRuntimeLength(source: ExpressionNode, sourceType: AbstractType | undefined, input: SyntaxInput): boolean {
  const operand = withoutParentheses(source);
  const call = operand.getFirstChild();
  // nothing follows the chain, "get( )-comp(len) && txt" is an expression
  const last = operand.getLastChild();
  // behind "->*" the offset and the length belong to the source itself, "get( )->*(len)"
  const parent = last?.get() instanceof Expressions.FieldOffset || last?.get() instanceof Expressions.FieldLength ? operand : last;
  return call instanceof ExpressionNode
    && call.get() instanceof Expressions.MethodCallChain
    && call.findDirectExpression(Expressions.NewObject) === undefined
    && call.findDirectExpression(Expressions.Cast) === undefined
    && parent instanceof ExpressionNode
    && (parent === operand || parent.get() instanceof Expressions.ComponentChain || parent.get() instanceof Expressions.AttributeChain)
    && lengthOf(sourceType) !== undefined
    && hasVariableExtent(parent, input);
}

/** true for a flat structure that starts with a character-like component, and a substring of type c whose length is only known at
 * runtime, "txt+1(len)" or "tab[ 1 ]-a(len)": whether it is longer than the character-like initial part is not known statically.
 * A substring of type n or x does not fit. The node is as in hasRuntimeLength, call it after the syntax of the node has run */
export function fitsStructureAtRuntime(node: ExpressionNode, structure: AbstractType | undefined, input: SyntaxInput): boolean {
  if (!(structure instanceof StructureType)
      || (characterStartLength(structure) ?? 0) === 0
      || hasRuntimeLength(node, input, {tableExpression: true}) === false) {
    return false;
  }
  const chain = node.get() instanceof Expressions.Target ? node : node.findDirectExpression(Expressions.FieldChain) ?? node;
  const field = findSubstring(chain, input)?.field;
  return field instanceof CharacterType || field instanceof StructureType;
}

/** An assignment between two data objects, one of them a substring whose length is only known at runtime: the types are not
 * compared statically, "struct = txt+1(len)", "txt+1(len) = struct". The result of an expression, of a method or of a table
 * expression has to fit a target of type c, see fitsStructureAtRuntime, and so has the source for a target behind a table expression.
 * The source is a Source, or a Target for "a = source = b". Call after the syntax of both nodes has run */
export function isAssignedAtRuntime(source: ExpressionNode, sourceType: AbstractType | undefined, target: ExpressionNode,
                                    input: SyntaxInput): boolean {
  const operand = withoutParentheses(source);
  if (hasRuntimeLength(operand, input, {tableExpression: true})
      || fitsStructureAtRuntime(target, TypeUtils.withoutHeader(sourceType), input)) {
    return true;
  }
  // "field" or "ref->*"
  const isDataObject = operand.getChildren()
    .every(c => c.get() instanceof Expressions.FieldChain || c.get() instanceof Expressions.Dereference);
  const chain = operand.get() instanceof Expressions.Target ? operand
    : isDataObject ? operand.findDirectExpression(Expressions.FieldChain) : undefined;
  return chain !== undefined
    && chain.findDirectExpression(Expressions.TableExpression) === undefined
    && hasRuntimeLength(target, input);
}

/** true if the substring has the type and the length of the parameter, or fits its generic type */
export function fitsParameter({field, length}: Substring, parameter: AbstractType | undefined): boolean {
  if (parameter === undefined
      || parameter instanceof VoidType
      || parameter instanceof UnknownType
      || parameter instanceof AnyType
      || parameter instanceof DataType
      || parameter instanceof SimpleType) {
    return true;
  }

  const fits = (type: {getLength(): number}) => length === undefined || length === type.getLength();

  if (field instanceof HexType || field instanceof XGenericType || field instanceof XSequenceType) {
    return (parameter instanceof HexType && fits(parameter))
      || parameter instanceof XGenericType
      || parameter instanceof XSequenceType
      // "<xseq>+1(2)" can be a part of an xstring
      || (field instanceof XSequenceType && parameter instanceof XStringType);
  } else if (parameter instanceof CLikeType) {
    return true;
  } else if (field instanceof CharacterType || field instanceof CGenericType || field instanceof CSequenceType
      || field instanceof StructureType) {
    return (parameter instanceof CharacterType && fits(parameter))
      || parameter instanceof CGenericType
      || parameter instanceof CSequenceType
      || (field instanceof CSequenceType && parameter instanceof StringType);
  }
  // a part of a date, time or numeric text field has type n
  return (parameter instanceof NumericType && fits(parameter))
    || parameter instanceof NGenericType;
}

/** true if the substring fits a parameter of a FORM typed with STRUCTURE: it has to be character-like and to cover the structure,
 * which has to be purely character-like. If the length is only known at runtime, it is checked at runtime */
export function fitsStructureTyping({field, length}: Substring, parameter: AbstractType): boolean {
  if (length === undefined || !(parameter instanceof StructureType) || parameter.containsVoid()) {
    return true;
  }
  const needed = characterLikeLength(parameter);
  return !(field instanceof HexType) && needed !== undefined && length >= needed;
}

function isGenericLength(field: AbstractType): boolean {
  return field instanceof CGenericType || field instanceof NGenericType || field instanceof XGenericType
    || field instanceof CSequenceType || field instanceof XSequenceType;
}

/** the length of the field an offset or length can access */
function lengthOf(field: AbstractType | undefined): number | undefined {
  if (field instanceof DateType) {
    return 8;
  } else if (field instanceof TimeType) {
    return 6;
  } else if (field instanceof StructureType) {
    return characterLikeLength(field) ?? characterStartLength(field);
  } else if (field instanceof CharacterType || field instanceof NumericType || field instanceof HexType) {
    return field.getLength();
  }
  return undefined;
}

/** "<c>" or "<c>+1(3)" with "FIELD-SYMBOLS <c> TYPE c.", the substring is generic too, also with a static length. The node is
 * a Target or a FieldChain, call it in the scope of the statement */
export function hasGenericLength(node: ExpressionNode, input: SyntaxInput): boolean {
  const symbol = node.findDirectExpression(Expressions.TargetFieldSymbol)
    ?? node.findDirectExpression(Expressions.SourceFieldSymbol);
  return symbol !== undefined
    && input.scope.findVariable(symbol.concatTokens())?.getMeta().includes(IdentifierMeta.GenericLength) === true;
}

/** length: undefined if it is only known at runtime, whole: a date, time or structure which is taken completely, "dat(8)",
 * keeps its type */
function extentOf(node: ExpressionNode, field: AbstractType, fieldLength: number | undefined,
                  input: SyntaxInput): {length: number | undefined, whole: boolean} {
  if (field instanceof CSequenceType || field instanceof XSequenceType || hasGenericLength(node, input)) {
    return {length: undefined, whole: false};
  }
  const offsetNode = node.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = node.findDirectExpression(Expressions.FieldLength);
  const offset = offsetNode === undefined ? 0 : FieldOffset.value(offsetNode, input);
  const isRest = lengthNode === undefined || FieldLength.isFull(lengthNode);
  const rest = offset === undefined || fieldLength === undefined ? undefined : fieldLength - offset;
  const length = isRest ? rest : FieldLength.value(lengthNode, input);

  // a length can take the whole character-like initial part of a structure, but not the whole structure
  const keepsType = field instanceof DateType || field instanceof TimeType
    || (field instanceof StructureType && (isRest || characterLikeLength(field) !== undefined));
  return {length, whole: keepsType && offset === 0 && length === fieldLength};
}
