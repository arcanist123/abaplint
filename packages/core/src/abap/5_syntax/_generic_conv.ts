import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataType, DateType, DecFloat16Type, DecFloat34Type,
  DecFloatType, FloatingPointType, FloatType, HexType, Integer8Type, IntegerType, NGenericType, NumericGenericType, NumericType,
  PackedType, PGenericType, SimpleType, StringType, StructureType, TableType, TimeType, UnknownType, UTCLongType, VoidType,
  XGenericType, XSequenceType, XStringType} from "../types/basic";
import {EnumType} from "../types/basic/enum_type";
import {calculationOf} from "./_bit_arithmetic";
import {booleanFunction} from "./_boolean_function";
import {BuiltInCall} from "./_builtin_call";
import {losslessCalculation, staticTypeOfOperand} from "./_exact";
import {constructors} from "./_parenthesized_operand";
import {SyntaxInput} from "./_syntax_input";
import {TypeUtils} from "./_type_utils";

/** longest field of type c or n */
const MAX_LENGTH = 262143;

/** "CONV #( ... )" or another constructor expression without a type of its own, it is the whole operand */
function isInferredConstructor(operand: ExpressionNode): boolean {
  return constructors.has(operand.getFirstToken().getStr().toUpperCase())
    && operand.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#";
}

/** the type of an operand, undefined if it does not count as known: a calculation, a numeric function, a field of a
 * generic type or length, a constructor expression with #
 * @param type the type Source gives for the operand */
function knownOperandType(operand: ExpressionNode, type: AbstractType, input: SyntaxInput): AbstractType | undefined {
  const calculation = calculationOf(operand, input);
  if (calculation.bit === true) {
    return XStringType.get();
  }
  const call = BuiltInCall.fromSource(operand, input);
  if (calculation.arithmetic === true || isInferredConstructor(operand) || (call !== undefined && BuiltInCall.isNumeric(call))) {
    return undefined;
  } else if (booleanFunction(operand) !== undefined) {
    return StringType.get();
  }

  const known = staticTypeOfOperand(operand, TypeUtils.withoutHeader(type) ?? type, input);
  return known instanceof VoidType || known instanceof UnknownType || known.isGeneric() ? undefined : known;
}

/** the type of the operand of "CONV #( dobj )", also undefined for every operand behind LET */
function knownType(body: ExpressionNode, bodyType: AbstractType, input: SyntaxInput): AbstractType | undefined {
  const operand = body.findDirectExpression(Expressions.Source);
  if (operand === undefined || body.findDirectExpression(Expressions.Let) !== undefined) {
    return undefined;
  }
  return knownOperandType(operand, bodyType, input);
}

function isFloat(type: AbstractType): boolean {
  return type instanceof FloatType || type instanceof FloatingPointType;
}

function isDecFloat(type: AbstractType): boolean {
  return type instanceof DecFloat16Type || type instanceof DecFloat34Type;
}

function isNumber(type: AbstractType): boolean {
  return type instanceof IntegerType
    || type instanceof Integer8Type
    || type instanceof PackedType
    || isFloat(type)
    || isDecFloat(type);
}

/** the length of c, n, d and t */
function characterLength(type: AbstractType): number | undefined {
  if (type instanceof CharacterType || type instanceof NumericType) {
    return type.getLength();
  } else if (type instanceof DateType) {
    return 8;
  }
  return type instanceof TimeType ? 6 : undefined;
}

/** the predefined output length of a type, as far as known */
function outputLength(type: AbstractType): number | undefined {
  if (type instanceof IntegerType) {
    return {1: 3, 2: 6, 4: 11}[type.getBytes()];
  } else if (type instanceof Integer8Type) {
    return 20;
  } else if (type instanceof PackedType) {
    // the digits, the sign and the decimal separator
    return type.getLength() * 2 + (type.getDecimals() > 0 ? 1 : 0);
  } else if (isFloat(type)) {
    // FLTP of the ABAP Dictionary has the output length 22
    return type.getDDICName() === undefined ? 24 : 22;
  } else if (type instanceof DecFloat16Type) {
    return 24;
  } else if (type instanceof DecFloat34Type) {
    return 46;
  } else if (type instanceof HexType) {
    return type.getLength() * 2;
  } else if (type instanceof UTCLongType) {
    return 30;
  }
  return characterLength(type);
}

/** the length of the operand converted to n, undefined for the types that do not give one */
function numericTextLength(type: AbstractType): number | undefined {
  if (type instanceof IntegerType) {
    return {1: 3, 2: 5, 4: 10}[type.getBytes()];
  } else if (type instanceof Integer8Type) {
    return 19;
  } else if (type instanceof PackedType) {
    return type.getDecimals() > 0 ? undefined : type.getLength() * 2 - 1;
  } else if (type instanceof HexType) {
    return 10;
  }
  return characterLength(type);
}

/** x with half the length of c, rounded up, and with the length 4 for the other types */
function byteLength(type: AbstractType): number | undefined {
  if (type instanceof CharacterType) {
    return Math.ceil(type.getLength() / 2);
  }
  return isNumber(type) || characterLength(type) !== undefined ? 4 : undefined;
}

/** A packed operand keeps its type, every other operand that can be converted to a number gives a packed number without
 * decimals, its length depends on the type of the operand. Undefined if the operand cannot be converted, like a bit
 * expression or a structure that is not character-like */
function packedType(known: AbstractType | undefined, bodyType: AbstractType, body: ExpressionNode,
                    input: SyntaxInput): AbstractType | undefined {
  const operand = TypeUtils.withoutHeader(bodyType);
  const source = body.findDirectExpression(Expressions.Source);
  if (operand instanceof VoidType || operand instanceof UnknownType) {
    return operand;
  } else if (operand instanceof EnumType
      || operand instanceof UTCLongType
      || new TypeUtils(input.scope).isElementaryForCompare(operand) === false
      || (source !== undefined && calculationOf(source, input).bit)) {
    return undefined;
  } else if (known instanceof PackedType) {
    return known;
  }
  const long = known !== undefined
    && (isDecFloat(known)
      || isFloat(known)
      || known instanceof StringType
      || ((known instanceof CharacterType || known instanceof NumericType) && known.getLength() > 15));
  return new PackedType(long ? 16 : 8, 0);
}

/** the operand matches the generic type of the parameter, so it is not converted */
function matches(known: AbstractType, generic: AbstractType, input: SyntaxInput): boolean {
  if (generic instanceof CSequenceType) {
    return known instanceof CharacterType || known instanceof StringType;
  } else if (generic instanceof CLikeType) {
    return characterLength(known) !== undefined
      || known instanceof StringType
      || (known instanceof StructureType && new TypeUtils(input.scope).isFlatCharLike(known));
  } else if (generic instanceof XSequenceType) {
    return known instanceof HexType || known instanceof XStringType;
  } else if (generic instanceof NumericGenericType) {
    return isNumber(known);
  } else if (generic instanceof DecFloatType) {
    return isDecFloat(known);
  } else if (generic instanceof PGenericType) {
    return known instanceof PackedType;
  } else if (generic instanceof CGenericType) {
    return known instanceof CharacterType;
  } else if (generic instanceof NGenericType) {
    return known instanceof NumericType;
  } else if (generic instanceof XGenericType) {
    return known instanceof HexType;
  }
  return generic instanceof SimpleType || generic instanceof AnyType || generic instanceof DataType;
}

/** the type # stands for if only the generic type of the parameter determines it, undefined if it does not give one */
function typeOfGeneric(generic: AbstractType, input: SyntaxInput): AbstractType | undefined {
  const ddic = input.scope.getDDIC();
  if (generic instanceof CLikeType || generic instanceof CSequenceType) {
    return ddic.lookupBuiltinType("STRING");
  } else if (generic instanceof XSequenceType) {
    return ddic.lookupBuiltinType("XSTRING");
  } else if (generic instanceof NumericGenericType || generic instanceof DecFloatType) {
    return ddic.lookupBuiltinType("DECFLOAT34", undefined, undefined, "DECFLOAT34");
  } else if (generic instanceof PGenericType) {
    return new PackedType(8, 0);
  }
  return undefined;
}

/** # of an actual parameter takes its type from the generic type of the parameter, if the operand does not give one.
 * For tables it depends on the kind and the key, they are not distinguished here */
export function isTypeFromGeneric(generic: AbstractType, input: SyntaxInput): boolean {
  return generic instanceof TableType || typeOfGeneric(generic, input) !== undefined;
}

/** The type # stands for in "CONV #( dobj )" passed to a parameter of a generic type, as described in the ABAP keyword
 * documentation, "CONV, Type Inference": an operand that matches the generic type keeps its type, for c, n, x and p the
 * length is derived from the operand, otherwise the generic type determines it. Undefined if nothing can be derived
 * @param body the operand of CONV, with LET if there is one
 * @param bodyType the type of the operand */
export function inferGenericConv(body: ExpressionNode, bodyType: AbstractType, generic: AbstractType,
                                 input: SyntaxInput): AbstractType | undefined {
  // the types of internal tables are not part of this
  if (generic instanceof TableType) {
    return undefined;
  }

  const known = knownType(body, bodyType, input);
  if (generic instanceof PGenericType) {
    return packedType(known, bodyType, body, input);
  } else if (known !== undefined && matches(known, generic, input)) {
    return known;
  }

  const derived = typeOfGeneric(generic, input);
  if (derived !== undefined) {
    return derived;
  } else if (known === undefined) {
    return undefined;
  }

  if (generic instanceof CGenericType) {
    const length = outputLength(known);
    return length === undefined ? undefined : new CharacterType(Math.min(length, MAX_LENGTH));
  } else if (generic instanceof NGenericType) {
    const length = numericTextLength(known);
    return length === undefined ? undefined : new NumericType(length);
  } else if (generic instanceof XGenericType) {
    const length = byteLength(known);
    return length === undefined ? undefined : new HexType(length);
  }
  return undefined;
}

/** actual parameters for formal parameters of a generic type. # has rules of its own there, other operand positions of a
 * generic type, like the target "<any> = COND #( ... )", do not have them */
const genericParameters = new WeakSet<ExpressionNode>();

/** Call before the actual parameter of a method or event is checked */
export function setFormalParameterType(actual: ExpressionNode | undefined, formal: AbstractType | undefined): void {
  if (actual !== undefined && formal?.isGeneric() === true) {
    genericParameters.add(actual);
  }
}

export function isGenericParameter(actual: ExpressionNode): boolean {
  return genericParameters.has(actual);
}

/** The type # stands for in "COND #( ... )", "SWITCH #( ... )" and "REDUCE #( ... )" passed to a parameter of a generic type,
 * as described in the ABAP keyword documentation, "Conditional Operator, Type Inference" and "Reduce Operator, Type
 * Inference": the type of the first result, or of the first declaration behind INIT, if it is known and matches the
 * generic type, otherwise the generic type determines it. If nothing can be derived it is the type of the first result
 * @param first the first result, or the source of the first declaration, undefined if its type cannot be known
 * @param run checks the first result with the given type for its own #, and returns its type */
export function inferGenericResult(first: ExpressionNode | undefined, generic: AbstractType, input: SyntaxInput,
                                   run: (target: AbstractType) => AbstractType | undefined): AbstractType | undefined {
  const derived = typeOfGeneric(generic, input);
  if (first === undefined || isInferredConstructor(first)) {
    // # of the first result takes the type of the whole expression
    const type = run(derived ?? generic);
    return derived ?? type;
  }

  const type = run(generic);
  if (type === undefined || type instanceof VoidType || type instanceof UnknownType || generic instanceof TableType) {
    return type;
  }
  const known = knownOperandType(first, type, input);
  return known !== undefined && matches(known, generic, input) ? known : derived ?? type;
}

/** the same for a first declaration with a type, "INIT x TYPE ty" */
export function inferGenericDeclaration(declared: AbstractType, generic: AbstractType, input: SyntaxInput): AbstractType {
  if (declared instanceof VoidType || declared instanceof UnknownType || generic instanceof TableType
      || (declared.isGeneric() === false && matches(declared, generic, input))) {
    return declared;
  }
  return typeOfGeneric(generic, input) ?? declared;
}

/** operands in positions that are known to give # no type, like "DATA(foo) = COND #( ... )". The absence of a target type
 * alone does not tell, it is also missing where the type of the position is just not passed on, "DO COND #( ... ) TIMES" */
const operandsWithoutType = new WeakSet<ExpressionNode>();

/** Call before the operand is checked */
export function setOperandWithoutType(operand: ExpressionNode | undefined): void {
  if (operand !== undefined) {
    operandsWithoutType.add(operand);
  }
}

export function isOperandWithoutType(operand: ExpressionNode): boolean {
  return operandsWithoutType.has(operand);
}

/** "EXACT #( ... )" as the operand of another EXACT */
const exactOperands = new WeakSet<ExpressionNode>();

/** the operand is "EXACT #( dobj )", and dobj has a type of its own. "EXACT #( CONV #( dobj ) )" is not part of this */
function isExactOfTyped(operand: ExpressionNode): boolean {
  const inner = operand.findDirectExpression(Expressions.Source);
  return inner !== undefined
    && operand.getFirstToken().getStr().toUpperCase() === "EXACT"
    && operand.getLastChild()?.concatTokens() === ")"
    && isInferredConstructor(operand)
    && ["NEW", "CAST"].includes(inner.getFirstToken().getStr().toUpperCase()) === false
    && (isInferredConstructor(inner) === false || isExactOfTyped(inner));
}

/** Call before the operand of EXACT is checked. Returns true if the operand is an EXACT # that takes the type of its own
 * operand, and not the type of the target: "EXACT #( EXACT #( dobj ) )" */
export function setExactOperand(operand: ExpressionNode | undefined): boolean {
  if (operand === undefined || isExactOfTyped(operand) === false) {
    return false;
  }
  exactOperands.add(operand);
  return true;
}

export function isExactOperand(source: ExpressionNode): boolean {
  return exactOperands.has(source);
}

/** The type # stands for in "EXACT #( ... )" passed to a parameter of a generic type, as described in the ABAP keyword
 * documentation, "EXACT, Lossless Operator", or used as the operand of another EXACT: decfloat34 for a lossless calculation,
 * otherwise the type of the operand. The generic type of the parameter does not matter. An operand of a generic type gives this generic type
 * @param type the type of the operand */
export function inferGenericExact(operand: ExpressionNode, type: AbstractType, input: SyntaxInput): AbstractType {
  if (type instanceof VoidType || type instanceof UnknownType) {
    return type;
  } else if (losslessCalculation(operand, input) !== undefined) {
    return input.scope.getDDIC().lookupBuiltinType("DECFLOAT34", undefined, undefined, "DECFLOAT34") ?? type;
  }
  return knownOperandType(operand, type, input)
    ?? staticTypeOfOperand(operand, TypeUtils.withoutHeader(type) ?? type, input);
}
