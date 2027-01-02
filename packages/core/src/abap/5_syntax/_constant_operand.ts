import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {InstanceArrow} from "../1_lexer/tokens";
import {CharacterType, Integer8Type, IntegerType, NumericType, ObjectReferenceType, PackedType, StringType,
  StructureType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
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

/** true if the "SimpleFieldChain2" is a constant or a component of one, also behind "->", "ref->two". Its number might not be
 * known, see constantNumber. False for a variable and for a name that cannot be resolved */
export function isConstantOperand(field: ExpressionNode, input: SyntaxInput): boolean {
  const children = field.getChildren();
  if (children.some(c => c.get() instanceof InstanceArrow) === false) {
    return findConstant(field, input) !== undefined;
  }

  const oo = new ObjectOriented(input.scope);
  let type: AbstractType | undefined;
  let next: number;
  if (children[0].get() instanceof Expressions.ClassName) {
    const def = input.scope.findObjectDefinition(children[0].concatTokens());
    type = oo.searchAttributeName(def, children[2]?.concatTokens())?.getType();
    next = 3;
  } else {
    const start = findChainStart(children, input.scope);
    type = start.variable?.getType();
    next = start.next;
  }

  // the chain is pairs of "->" or "-" and a name
  for (; next + 1 < children.length; next += 2) {
    const name = children[next + 1].concatTokens();
    if (children[next].get() instanceof InstanceArrow && type instanceof ObjectReferenceType) {
      const def = input.scope.findObjectDefinition(type.getIdentifierName());
      if (oo.searchConstantName(def, name) !== undefined) {
        return true;
      }
      type = oo.searchAttributeName(def, name)?.getType();
    } else {
      type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
    }
  }
  return false;
}

/** The number a constant, or a component of a structured one, stands for. Undefined for a variable,
 * and if the value is not known or not a whole number without sign */
export function constantNumber(field: ExpressionNode, input: SyntaxInput): number | undefined {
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
  const digits = value.match(/^(['`]?)(\d+)\1$/)?.[2];
  if (digits === undefined) {
    return undefined;
  } else if (type instanceof CharacterType || type instanceof NumericType) {
    // a longer value does not fit the constant
    return digits.length <= type.getLength() ? Number(digits) : undefined;
  } else if (type instanceof IntegerType || type instanceof Integer8Type || type instanceof StringType
      || (type instanceof PackedType && type.getDecimals() === 0)) {
    return Number(digits);
  }
  // eg. the digits of a byte-like constant are hexadecimal
  return undefined;
}
