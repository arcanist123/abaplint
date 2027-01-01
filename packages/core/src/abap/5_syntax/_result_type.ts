import {ExpressionNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {UnknownType, VoidType} from "../types/basic";
import {TypeUtils} from "./_type_utils";

/** the types of the results of "COND #( ... )" and other constructor expressions where "#" stands for the type of the
 * operand position */
const resultTypes = new WeakMap<ExpressionNode, AbstractType>();

/** Called by Source with the type the body of the expression gives, for COND and SWITCH this is the type of the first result
 * @param result the first result, it can be such an expression itself */
export function recordResultType(source: ExpressionNode, type: AbstractType | undefined, result?: ExpressionNode): void {
  const found = (result && resultTypes.get(result)) ?? type;
  if (found !== undefined) {
    resultTypes.set(source, found);
  }
}

/** NEW and CAST give a reference, so "#" takes no type from an operand position of type i, like "DO NEW #( 5 ) TIMES" */
export function canBeReference(type: AbstractType): boolean {
  return TypeUtils.isReference(type) || type.isGeneric() || type instanceof VoidType || type instanceof UnknownType;
}

export function resultType(source: ExpressionNode): AbstractType | undefined {
  return resultTypes.get(source);
}
