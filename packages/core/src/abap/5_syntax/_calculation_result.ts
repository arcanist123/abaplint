import {ExpressionNode} from "../nodes";
import {PackedType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {BuiltIn} from "./_builtin";
import {BuiltInCall} from "./_builtin_call";
import {isArithmetic, withoutParentheses} from "./_parenthesized_operand";
import {runtimeLengthKeyType} from "./_runtime_length";
import {SyntaxInput} from "./_syntax_input";
import {inferredGroupKeyType, inferredType} from "./expressions/_substring";

/** The type of a data object declared from the source, "DATA(x) = p * 2", for a calculation see calculatedType,
 * for a substring behind a method call, a CAST or a table expression see inferredType */
export function declaredType<T extends AbstractType | undefined>(type: T, source: ExpressionNode, input: SyntaxInput): T | AbstractType {
  return calculatedType(type, source, input) ?? inferredType(type, source);
}

/** The type of a group key, "GROUP BY p * 2 INTO DATA(x)", differs from declaredType for some substrings */
export function groupKeyType<T extends AbstractType | undefined>(type: T, source: ExpressionNode, input: SyntaxInput): T | AbstractType {
  return calculatedType(type, source, input)
    ?? runtimeLengthKeyType(type, source, input)
    ?? inferredGroupKeyType(type, source);
}

/** a packed calculation, or a function like "abs( p )", gives p LENGTH 8 DECIMALS 0, not the type of an operand */
function calculatedType(type: AbstractType | undefined, source: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
  if (type instanceof PackedType
      && (isArithmetic(withoutParentheses(source), {bit: true}) || isCalculatingFunction(source, input))) {
    return new PackedType(8, 0);
  }
  return undefined;
}

/** the source is a call of a built-in function which calculates in the calculation type, "abs( foo )" */
function isCalculatingFunction(source: ExpressionNode, input: SyntaxInput): boolean {
  const call = BuiltInCall.fromSource(source, input);
  return call !== undefined && BuiltIn.getCalculationArguments(BuiltInCall.callName(call)) !== undefined;
}
