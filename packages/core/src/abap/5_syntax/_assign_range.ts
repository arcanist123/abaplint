import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {INode} from "../nodes/_inode";
import {TableType, UnknownType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {ClassAttribute} from "../types/class_attribute";
import {ClassConstant} from "../types/class_constant";
import {IdentifierMeta} from "../types/_typed_identifier";
import {findChainStart} from "./_dashed_variable";
import {FieldChain} from "./expressions/field_chain";
import {numberLength} from "./expressions/_substring";
import {bytesFromComponent} from "./_fragment_view";
import {SubstringRange, SyntaxInput} from "./_syntax_input";

const PARAMETERS: readonly IdentifierMeta[] = [
  IdentifierMeta.MethodImporting, IdentifierMeta.MethodExporting, IdentifierMeta.MethodChanging, IdentifierMeta.MethodReturning,
  IdentifierMeta.FunctionModuleImporting, IdentifierMeta.FunctionModuleExporting, IdentifierMeta.FunctionModuleChanging,
  IdentifierMeta.FunctionModuleTables, IdentifierMeta.EventParameter, IdentifierMeta.FormParameter];

/** The limits of the data object behind RANGE for an offset or length of the source of ASSIGN, "ASSIGN f-a+4(1) TO <fs> RANGE f".
 * They are not known statically if the source or the range is a field symbol or a formal parameter, or for a range of a
 * generic type. Returns undefined if the source is not a part of the range, then the limits of the source itself apply */
export function assignRange(source: ExpressionNode, range: ExpressionNode, rangeType: AbstractType | undefined,
                            input: SyntaxInput): SubstringRange | undefined {
  const sourceChain = source.findDirectExpression(Expressions.FieldChain);
  const rangeChain = range.findDirectExpression(Expressions.FieldChain);
  if (sourceChain === undefined || rangeChain === undefined
      || rangeChain.findDirectExpression(Expressions.TableExpression) !== undefined) {
    // RANGE is expected to take a data object, not an expression
    return undefined;
  } else if (rangeType === undefined || rangeType instanceof VoidType || rangeType instanceof UnknownType || rangeType.isGeneric()
      || isKnownAtRuntime(sourceChain, nameOf(source), input) || isKnownAtRuntime(rangeChain, nameOf(range), input)) {
    return {};
  }

  const components = componentsBehind(source, sourceChain, range, rangeChain, input);
  if (components === undefined) {
    return undefined;
  } else if (isBuiltIn(rangeChain, input) || rangeChain.findDirectExpression(Expressions.FieldOffset) !== undefined) {
    return {};
  }
  const isPart = rangeChain.getChildren().some(isSubstring);
  const field = isPart ? FieldChain.fieldOfSubstring(rangeChain) : rangeType;
  const type = field instanceof TableType && field.isWithHeader() ? field.getRowType() : field;
  if (type === undefined) {
    return {};
  }
  const bytes = bytesFromComponent(type, components);
  const total = bytesFromComponent(type, []);
  const bytesBefore = bytes === undefined || total === undefined ? undefined : total - bytes;
  // the end of "f(4)" is not known here, but its start is the one of "f"
  return {bytes: isPart ? undefined : bytes, bytesBefore, isNumber: numberLength(type) !== undefined};
}

/** a field symbol or formal parameter, or a component of it, but not what a reference in it points to */
function isKnownAtRuntime(chain: ExpressionNode, name: string, input: SyntaxInput): boolean {
  if (/->|=>|\[/.test(name)) {
    return false;
  }
  return chain.getChildren()[0].get() instanceof Expressions.SourceFieldSymbol || startsWithParameter(chain, input);
}

/** a formal parameter or a component of it, but not what a reference in it points to */
export function isPartOfParameter(operand: ExpressionNode, input: SyntaxInput): boolean {
  const chain = operand.findDirectExpression(Expressions.FieldChain);
  return chain !== undefined && /->|=>|\[/.test(nameOf(operand)) === false && startsWithParameter(chain, input);
}

function startsWithParameter(chain: ExpressionNode, input: SyntaxInput): boolean {
  const children = chain.getChildren();
  return children[0].get() instanceof Expressions.SourceField
    && findChainStart(children, input.scope).variable?.getMeta().some(m => PARAMETERS.includes(m)) === true;
}

/** the names of the components that lead from the range to the source, empty if both are the same data object, undefined
 * if the source is not a part of the range */
function componentsBehind(source: ExpressionNode, sourceChain: ExpressionNode, range: ExpressionNode, rangeChain: ExpressionNode,
                          input: SyntaxInput): string[] | undefined {
  // "ref->*-comp" is the same as "ref->comp", and "attr" the same as "me->attr". This applies to the source only,
  // "ref->comp" is not expected to be accepted with RANGE ref->*, nor "attr-comp" with RANGE attr
  let name = nameOf(source).replace(/->\*-/g, "->");
  const first = sourceChain.getChildren()[0];
  if (first.get() instanceof Expressions.SourceField) {
    const start = findChainStart(sourceChain.getChildren(), input.scope);
    if (start.variable instanceof ClassAttribute || start.variable instanceof ClassConstant) {
      name = "me->" + name;
    } else if (start.next > rangeChain.getChildren().length && isBuiltIn(sourceChain, input) === false) {
      // a variable with a dash in its name, "a-b", is not a component of "a"
      return undefined;
    }
  }

  const prefix = nameOf(range);
  const rest = name.substring(prefix.length);
  if (name.startsWith(prefix) === false || /^(-[^->[(]+)*$/.test(rest) === false) {
    return undefined;
  }
  return rest.split("-").slice(1);
}

function isBuiltIn(chain: ExpressionNode, input: SyntaxInput): boolean {
  return input.scope.findVariable(chain.getFirstToken().getStr())?.getMeta().includes(IdentifierMeta.BuiltIn) === true;
}

/** the operand without its offset and length, "->*" at the end is a part of the chain or follows it */
function nameOf(operand: ExpressionNode): string {
  const parts = operand.getChildren().flatMap(c =>
    c instanceof ExpressionNode && c.get() instanceof Expressions.FieldChain ? c.getChildren() : [c]);
  return parts.filter(c => isSubstring(c) === false).map(c => c.concatTokens()).join("").toLowerCase();
}

function isSubstring(node: INode): boolean {
  return node.get() instanceof Expressions.FieldOffset || node.get() instanceof Expressions.FieldLength;
}
