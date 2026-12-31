import {InstanceArrow} from "../1_lexer/tokens";
import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {INode} from "../nodes/_inode";
import {CGenericType, CharacterType, DataReference, DateType, HexType, NumericType, ObjectReferenceType, StructureType, TimeType,
  VoidType, XGenericType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {characterLikeLength} from "./_character_start";
import {findChainStart} from "./_dashed_variable";
import {ObjectOriented} from "./_object_oriented";
import {SyntaxInput} from "./_syntax_input";
import {FieldLength} from "./expressions/field_length";
import {hasVariablePart, substringOfOperand} from "./expressions/_substring";

/** The type of a group key from a substring whose length is only known at runtime, "GROUP BY comp+1(len)" or "GROUP BY comp+off":
 * the generic type c, n or x, which stands for the length 1. It is void if the length might be known, but not to abaplint.
 * Undefined for every other source. "type" is the type of the source, whose syntax has run */
export function runtimeLengthKeyType(type: AbstractType | undefined, source: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
  const lengthOne = lengthOneType(type);
  if (lengthOne === undefined) {
    return undefined;
  }
  const {offset, length} = substringOfOperand(source);
  // without a length, or with "*", the length depends on the offset
  const decisive = length === undefined || FieldLength.isFull(length) ? offset : length;
  if (decisive === undefined || hasVariablePart([decisive], input) === false) {
    return undefined;
  }
  return isKnownVariable(decisive, input) ? lengthOne : VoidType.get("GroupKey");
}

/** undefined if a part of the field has no length, eg. the one of a string */
function lengthOneType(field: AbstractType | undefined): AbstractType | undefined {
  if (field instanceof CharacterType || field instanceof CGenericType
      || (field instanceof StructureType && characterLikeLength(field) !== undefined)) {
    return new CharacterType(1);
  } else if (field instanceof NumericType || field instanceof DateType || field instanceof TimeType) {
    return new NumericType(1);
  } else if (field instanceof HexType || field instanceof XGenericType) {
    return new HexType(1);
  }
  return undefined;
}

/** For an offset or length in which hasVariablePart found no constant: false if it might still be one, a constant of an
 * unknown class, "voided=>foo", or one behind a reference, "ref->foo" */
function isKnownVariable(offsetOrLength: ExpressionNode, input: SyntaxInput): boolean {
  const children = offsetOrLength.findDirectExpression(Expressions.SimpleFieldChain2)?.getChildren() ?? [];
  if (children.length === 0) {
    return false;
  }

  const arrows = children.filter(c => c.get() instanceof InstanceArrow);
  if (arrows.length > 0) {
    if (arrows.length > 1 || children[1] !== arrows[0]) {
      return false;
    }
    const type = input.scope.findVariable(children[0].concatTokens())?.getType();
    return type instanceof DataReference
      || (type instanceof ObjectReferenceType && isVariableAttribute(type.getIdentifierName(), children[2], input));
  } else if (children[0].get() instanceof Expressions.ClassName) {
    return isVariableAttribute(children[0].concatTokens(), children[2], input);
  }
  return findChainStart(children, input.scope).variable !== undefined;
}

function isVariableAttribute(className: string, attribute: INode | undefined, input: SyntaxInput): boolean {
  const def = input.scope.findObjectDefinition(className);
  const name = attribute?.getFirstToken().getStr();
  const oo = new ObjectOriented(input.scope);
  return oo.searchConstantName(def, name) === undefined && oo.searchAttributeName(def, name) !== undefined;
}
