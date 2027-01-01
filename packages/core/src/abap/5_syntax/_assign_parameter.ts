import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {AnyType, CGenericType, CharacterType, DataType, HexType, NumericType, TableType, UnknownType, VoidType,
  XGenericType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {IdentifierMeta} from "../types/_typed_identifier";
import {isPartOfParameter} from "./_assign_range";
import {BasicTypes} from "./basic_types";
import {FieldChain} from "./expressions/field_chain";
import {FieldLength} from "./expressions/field_length";
import {isNegativeOffsetOrLength, isPartOfFieldSymbol, numberLength, staticOffsetOrLength} from "./expressions/_substring";
import {bytesFromComponent} from "./_fragment_view";
import {SubstringRange, SyntaxInput, syntaxIssue} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";
import {checkFieldSymbolTyping, hasGenericLengthFieldSymbol} from "./_typing_check";

/** "ASSIGN p-a+4(1) TO <fs>" without RANGE, where "p" is a formal parameter: its limits are only known at runtime, like the
 * ones of a field symbol. With a name as the offset or length, "c+one(4)", the limits of the field are not looked at either,
 * also for a constant. Returns undefined if the limits of the field apply. That is also the case for the forms that take
 * no offset or length of a static data object at all: an inline field symbol, INCREMENT and ELSE UNASSIGN */
export function assignSourceRange(statement: StatementNode, source: ExpressionNode, input: SyntaxInput): SubstringRange | undefined {
  const isKnown = isPartOfParameter(source, input) === false
    && isPartOfFieldSymbol(source.findDirectExpression(Expressions.FieldChain)?.getChildren() ?? []) === false
    && hasNamedOffsetOrLength(source) === false;
  return isKnown || takesNoSubstring(statement) ? undefined : {};
}

function takesNoSubstring(statement: StatementNode): boolean {
  const target = statement.findDirectExpression(Expressions.FSTarget);
  return target?.findDirectExpression(Expressions.InlineFS) !== undefined
    || hasWord(statement, "INCREMENT")
    || hasWord(statement, "UNASSIGN");
}

function hasNamedOffsetOrLength(source: ExpressionNode): boolean {
  const chain = source.findDirectExpression(Expressions.FieldChain);
  return chain?.findDirectExpressionsMulti([Expressions.FieldOffset, Expressions.FieldLength])
    .some(n => n.findDirectExpression(Expressions.SimpleFieldChain2) !== undefined) === true;
}

/** A substring outside of the field is accepted by assignSourceRange, and one with a negative number by
 * checkNegativeSubstring, but it has a type and a length, which must fit the typing of the field symbol or the type behind
 * CASTING. "type" is the one of the substring, "likeType" the one of the operand of CASTING LIKE */
export function checkAssignParameter(statement: StatementNode, source: ExpressionNode, type: AbstractType | undefined,
                                     likeType: AbstractType | undefined, input: SyntaxInput): void {
  const target = statement.findDirectExpression(Expressions.FSTarget);
  const chain = source.findDirectExpression(Expressions.FieldChain);
  const lengthNode = chain?.findDirectExpression(Expressions.FieldLength);
  const field = chain ? FieldChain.fieldOfSubstring(chain) : undefined;
  if (target === undefined || field === undefined) {
    return;
  } else if (takesNoSubstring(statement)) {
    // without RANGE the limits of the field apply, and a negative number is reported by checkNegativeSubstring
    if (chain?.getChildren().some(n => isNegativeOffsetOrLength(n, input)) === false) {
      const message = `ASSIGN, the offset or length of "${source.concatTokens()}" is not possible here`;
      input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    }
    return;
  }

  const symbolType = fieldSymbolType(target, input);
  if (hasWord(statement, "CASTING")) {
    const casting = castingType(statement, symbolType, likeType, input);
    if (casting !== undefined && fitsCasting(field, lengthNode, casting, input) === false) {
      const message = `"${source.concatTokens()}" does not fit the type of CASTING`;
      input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    }
  } else if (hasWord(statement, "TYPE") || hasWord(statement, "DECIMALS")) {
    return;
  } else if (isComplete(symbolType)
      && (isOtherLength(field, lengthNode, input) || symbolType instanceof TableType || TypeUtils.isReference(symbolType))) {
    const message = `"${source.concatTokens()}" does not fit the typing of field symbol "${target.concatTokens()}"`;
    input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
  } else {
    checkFieldSymbolTyping(target, type, input);
  }
}

/** the length is 0 or negative, or not the one of a numeric field or utclong, which has no other substrings with a type */
function isOtherLength(field: AbstractType, lengthNode: ExpressionNode | undefined, input: SyntaxInput): boolean {
  if (lengthNode === undefined) {
    return false;
  }
  const whole = numberLength(field);
  return whole === undefined ? (FieldLength.value(lengthNode, input) ?? 1) <= 0
    : (staticOffsetOrLength(lengthNode, input) ?? whole) !== whole;
}

/** c, n, p or x without a length, or a type */
type CastingType = "C" | "N" | "P" | "X" | AbstractType;

/** the type behind CASTING, or without one the type of the field symbol, undefined if it is not known statically */
function castingType(statement: StatementNode, symbolType: CastingType | undefined, likeType: AbstractType | undefined,
                     input: SyntaxInput): CastingType | undefined {
  if (hasWord(statement, "LIKE")) {
    const operand = statement.findExpressionAfterToken("LIKE");
    return operand && hasGenericLengthFieldSymbol(operand, input) || likeType?.isGeneric() ? undefined : likeType;
  } else if (hasWord(statement, "TYPE")) {
    const name = statement.findDirectExpression(Expressions.TypeName);
    return genericLengthType(name?.concatTokens()) ?? new BasicTypes(input).resolveTypeName(name);
  }
  return symbolType;
}

/** The type must be complete, or c, n, p or x, and flat. It has to fit into the field and into the substring, but a constant as
 * the length is not looked at. A byte or numeric field is only cast to c or n if it takes whole characters, and a numeric one
 * to p if it has the 8 bytes of a p without a length */
function fitsCasting(field: AbstractType, lengthNode: ExpressionNode | undefined, casting: CastingType, input: SyntaxInput): boolean {
  const isNumber = lengthNode?.findDirectExpression(Expressions.SimpleFieldChain2) === undefined;
  const length = lengthNode && isNumber ? FieldLength.value(lengthNode, input) : undefined;
  const whole = numberLength(field);
  const inBytes = field instanceof HexType || whole !== undefined;
  if (casting === "P") {
    return whole === undefined || isNumber === false || (length ?? whole) >= 8;
  } else if (typeof casting === "string") {
    return !(inBytes && (casting === "C" || casting === "N") && length !== undefined && length % 2 === 1);
  } else if (casting instanceof VoidType || casting instanceof UnknownType || casting.containsVoid()
      || (casting instanceof TableType && casting.isWithHeader())) {
    return true;
  } else if (casting.isGeneric() || TypeUtils.isDeep(casting)) {
    return false;
  }
  const substring = length && length > 0 ? length * (inBytes ? 1 : 2) : Infinity;
  const available = Math.min(substring, bytesFromComponent(field, []) ?? Infinity);
  return (bytesFromComponent(casting, []) ?? 0) <= available;
}

function fieldSymbolType(target: ExpressionNode, input: SyntaxInput): CastingType | undefined {
  const name = target.findDirectExpression(Expressions.TargetFieldSymbol)?.concatTokens();
  const symbol = name === undefined ? undefined : input.scope.findVariable(name);
  const type = symbol?.getType();
  if (symbol?.getMeta().includes(IdentifierMeta.GenericLength) !== true) {
    return type;
  }
  return type instanceof CharacterType || type instanceof CGenericType ? "C"
    : type instanceof NumericType ? "N"
      : type instanceof HexType || type instanceof XGenericType ? "X" : "P";
}

function genericLengthType(name: string | undefined): "C" | "N" | "P" | "X" | undefined {
  const upper = name?.toUpperCase();
  return upper === "C" || upper === "N" || upper === "P" || upper === "X" ? upper : undefined;
}

function isComplete(type: CastingType | undefined): type is AbstractType {
  return type instanceof AbstractType && type.isGeneric() === false && type.containsVoid() === false
    && !(type instanceof VoidType) && !(type instanceof UnknownType) && !(type instanceof AnyType) && !(type instanceof DataType);
}

function hasWord(statement: StatementNode, word: string): boolean {
  return statement.findDirectTokenByText(word) !== undefined;
}
