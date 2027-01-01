import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../nodes";
import {CharacterType, DataReference, DateType, GenericObjectReferenceType, HexType, NumericType, ObjectReferenceType, StringType,
  StructureType, TableType, TimeType, XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {Dash, ParenLeft} from "../1_lexer/tokens";
import {characterLikeLength, characterStartLength} from "./_character_start";
import {FieldChain} from "./expressions/field_chain";
import {FieldLength} from "./expressions/field_length";
import {isNegativeOffsetOrLength, partType} from "./expressions/_substring";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {hasGenericLengthFieldSymbol} from "./_typing_check";

/** A negative number as the offset or length, "c+-4(1)", is only parsed for the source of ASSIGN, a constant with a
 * negative value, "c+neg(1)", stands for the same. This reports both in the forms of ASSIGN that are not expected to take an
 * offset or length at all, and without a length behind a static data object.
 * isOutsideRange: the source is not a part of the data object behind RANGE. The limits of the field and of RANGE are checked with
 * the substring itself. To be called after the syntax of the source */
export function checkNegativeSubstring(statement: StatementNode, source: ExpressionNode | undefined, isOutsideRange: boolean,
                                       input: SyntaxInput): void {
  const chain = source?.findDirectExpression(Expressions.FieldChain);
  const offset = chain?.findDirectExpression(Expressions.FieldOffset);
  const length = chain?.findDirectExpression(Expressions.FieldLength);
  const negative = [offset, length].find(n => n !== undefined && isNegativeOffsetOrLength(n, input));
  if (source === undefined || chain === undefined || negative === undefined) {
    return;
  }

  const assignSource = statement.findDirectExpression(Expressions.AssignSource);
  const target = statement.findDirectExpression(Expressions.FSTarget);
  let message: string | undefined = undefined;
  if (assignSource?.getChildren().length !== 1 || source.getChildren().length !== 1
      || target?.findDirectExpression(Expressions.InlineFS) !== undefined
      || statement.findDirectTokenByText("INCREMENT") !== undefined
      || statement.findDirectTokenByText("UNASSIGN") !== undefined
      || chain.findDirectExpression(Expressions.TableBody) !== undefined
      || chain.getChildren().some(c => c.get() instanceof ParenLeft)) {
    message = `ASSIGN, the offset or length "${negative.concatTokens()}" is not possible here`;
  } else if (length === undefined && isPartOfFieldSymbol(chain) === false) {
    message = "ASSIGN, an offset needs a length";
  } else if (isOutsideRange) {
    message = `ASSIGN, "${source.concatTokens()}" is not a part of the data object behind RANGE`;
  } else if (hasSubstrings(FieldChain.fieldOfSubstring(chain)) === false) {
    message = `ASSIGN, "${source.concatTokens()}", the type of the field does not permit an offset or length`;
  }
  if (message !== undefined) {
    input.issues.push(syntaxIssue(input, negative.getFirstToken(), message));
  }
}

/** The type of "c+-4(1)" or "c(-1)", if the length is known, it must fit the field symbol like the one of a substring outside of
 * a parameter. "type" is the one of the source. Undefined without a negative number or constant, and for a generic field */
export function negativeSubstringType(source: ExpressionNode | undefined, type: AbstractType | undefined,
                                      input: SyntaxInput): AbstractType | undefined {
  const chain = source?.findDirectExpression(Expressions.FieldChain);
  const offsetNode = chain?.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = chain?.findDirectExpression(Expressions.FieldLength);
  const length = lengthNode ? FieldLength.value(lengthNode, input) : undefined;
  const field = chain ? FieldChain.fieldOfSubstring(chain) : undefined;
  if (source === undefined || chain === undefined || length === undefined || field === undefined
      || [offsetNode, lengthNode].some(n => n !== undefined && isNegativeOffsetOrLength(n, input)) === false
      || field.isGeneric() || hasGenericLengthFieldSymbol(source, input)) {
    return undefined;
  } else if (length > 0 && (field instanceof CharacterType || field instanceof HexType || field instanceof NumericType
      || field instanceof DateType || field instanceof TimeType)) {
    // behind a field symbol the type of the source is the one of the whole field
    const whole = field instanceof DateType ? 8 : field instanceof TimeType ? 6 : field.getLength();
    return partType(field, length, whole);
  }
  return type;
}

/** "<fs>" or "<fs>-comp", but not what a reference in it points to */
function isPartOfFieldSymbol(chain: ExpressionNode): boolean {
  const [first, ...rest] = chain.getChildren();
  return first.get() instanceof Expressions.SourceFieldSymbol && rest.every(c => c instanceof TokenNode
    ? c.get() instanceof Dash : c.get() instanceof Expressions.ComponentName || c.get() instanceof Expressions.FieldOffset);
}

/** numbers are reported by the check of the substring */
function hasSubstrings(type: AbstractType | undefined): boolean {
  if (type instanceof StructureType) {
    return type.containsVoid() || type.containsUnknown() || (characterLikeLength(type) ?? characterStartLength(type) ?? 0) > 0;
  }
  return !(type instanceof StringType || type instanceof XStringType || type instanceof DataReference
    || type instanceof ObjectReferenceType || type instanceof GenericObjectReferenceType
    || (type instanceof TableType && type.isWithHeader() === false));
}
