import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {InstanceArrow} from "../1_lexer/tokens";
import {CharacterType, Integer8Type, IntegerType, NumericType, PackedType, StringType} from "../types/basic";
import {ClassAttribute} from "../types/class_attribute";
import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {ObjectOriented} from "./_object_oriented";
import {SyntaxInput} from "./_syntax_input";
import {constantComponent, findChainStart} from "./_dashed_variable";

/** A constant, CONSTANTS, not a READ-ONLY attribute. With builtIn also a built-in constant that has a value, "space",
 * the built-in system fields, "sy-index", have none */
export function isConstant(identifier: TypedIdentifier, options?: {builtIn: boolean}): boolean {
  if (identifier instanceof ClassAttribute) {
    return false;
  }
  const meta = identifier.getMeta();
  if (meta.includes(IdentifierMeta.ReadOnly) === false) {
    return false;
  } else if (meta.includes(IdentifierMeta.Static)) {
    return true;
  }
  return options?.builtIn === true && meta.includes(IdentifierMeta.BuiltIn) && identifier.getValue() !== undefined;
}

/** The constant a "SimpleFieldChain2" starts with, undefined for a variable.
 * An attribute behind "->" is not resolved here */
export function findConstant(field: ExpressionNode, input: SyntaxInput): TypedIdentifier | undefined {
  const children = field.getChildren();
  if (children.some(c => c.get() instanceof InstanceArrow)) {
    return undefined;
  }

  if (children[0].get() instanceof Expressions.ClassName) {
    const def = input.scope.findObjectDefinition(children[0].concatTokens());
    return new ObjectOriented(input.scope).searchConstantName(def, children[2]?.concatTokens());
  }

  const found = findChainStart(children, input.scope).variable;
  return found !== undefined && isConstant(found) ? found : undefined;
}

/** The number a constant, or a component of a structured one, stands for. Undefined for a variable,
 * and if the value is not known or not a whole number without sign */
export function constantNumber(field: ExpressionNode, input: SyntaxInput): number | undefined {
  const text = wholeNumber(field, input);
  return text === undefined || text.includes("-") ? undefined : Number(text);
}

/** Like constantNumber, but also for a value with a sign, "-4", or "4-" in quotes */
export function signedConstantNumber(field: ExpressionNode, input: SyntaxInput): number | undefined {
  const text = wholeNumber(field, input);
  return text?.endsWith("-") ? -Number(text.slice(0, -1)) : text === undefined ? undefined : Number(text);
}

/** A constant, or a component of a structured one, with a value below zero, "-4", or "4-" in quotes.
 * False for a variable, and if the value is not known or not a whole number */
export function isNegativeConstant(field: ExpressionNode, input: SyntaxInput): boolean {
  const text = wholeNumber(field, input);
  return text !== undefined && text.includes("-") && /[1-9]/.test(text);
}

// the value of a constant as it is written, without quotes, undefined if it is not a whole number
function wholeNumber(field: ExpressionNode, input: SyntaxInput): string | undefined {
  const constant = findConstant(field, input);
  if (constant === undefined) {
    return undefined;
  }

  const children = field.getChildren();
  // a class name is followed by "=>" and the attribute name
  const next = children[0].get() instanceof Expressions.ClassName ? 3 : findChainStart(children, input.scope).next;
  const {type, value} = constantComponent(constant, children, next);

  if (typeof value !== "string") {
    return undefined;
  }
  const text = value.match(/^(['`]?)(-?\d+|\d+-)\1$/)?.[2];
  if (text === undefined) {
    return undefined;
  } else if (type instanceof CharacterType || type instanceof NumericType) {
    // a longer value does not fit the constant, and a numeric text has no sign
    return text.length <= type.getLength() && !(type instanceof NumericType && text.includes("-")) ? text : undefined;
  } else if (type instanceof IntegerType || type instanceof Integer8Type || type instanceof StringType
      || (type instanceof PackedType && type.getDecimals() === 0)) {
    return text;
  }
  // eg. the digits of a byte-like constant are hexadecimal
  return undefined;
}
