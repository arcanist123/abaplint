import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {InstanceArrow} from "../1_lexer/tokens";
import {CharacterType, DataReference, DateType, HexType, NumericType, ObjectReferenceType, StringType, StructureType, TableType,
  TimeType, UTCLongType, UnknownType, VoidType, XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {characterLikeLength} from "./_character_start";
import {findConstant} from "./_constant_operand";
import {elementaryComponents} from "./_itab_where";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";
import {FieldChain} from "./expressions/field_chain";
import {FieldLength} from "./expressions/field_length";
import {FieldOffset} from "./expressions/field_offset";
import {numericByteLength, offsetLengthType} from "./expressions/_substring";
import {ReferenceType} from "./_reference";

type Substring = {
  offset: number,
  /** Infinity for the rest of the component */
  length: number,
};

/** The characters or bytes of an elementary component which are used, to is Infinity up to its end */
export type ComponentPart = {
  leaf: string,
  from: number,
  to: number,
  /** false for the further components in a substring of a structure */
  first: boolean,
};

/** The offset and the length behind the component, undefined if there is none, "a()" counts as "a" and "a+(1)" as "a(1)" */
function findSubstring(chain: ExpressionNode, input: SyntaxInput): Substring | undefined {
  const offsetNode = chain.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = chain.findDirectExpression(Expressions.FieldLength);
  const offset = offsetNode ? FieldOffset.value(offsetNode, input) : undefined;
  const length = lengthNode ? FieldLength.value(lengthNode, input) : undefined;
  if (offsetNode === undefined && (lengthNode === undefined || Number.isNaN(length))) {
    return undefined;
  }
  return {offset: offset || 0, length: length || Infinity};
}

/** The type of a component with an offset or a length in a condition for a table key, "a+1(1)". Unlike in other operands,
 *  only numbers and constants are possible, and a substring of a date or time is always of type n.
 *  Void if reported, and if the substring is not known */
export function componentSubstringType(type: AbstractType | undefined, chain: ExpressionNode,
                                       input: SyntaxInput): AbstractType | undefined {
  if (type === undefined || type instanceof VoidType || type instanceof UnknownType
      || findSubstring(chain, input) === undefined) {
    return type;
  }

  const report = (message: string) => {
    input.issues.push(syntaxIssue(input, chain.getFirstToken(), message));
    return VoidType.get(CheckSyntaxKey);
  };

  if (type instanceof StringType || type instanceof XStringType || type instanceof UTCLongType || type instanceof TableType
      || type instanceof DataReference || type instanceof ObjectReferenceType || numericByteLength(type) !== undefined) {
    return report(`An offset or a length is not possible for "${chain.concatTokens()}" of type "${type.toABAP()}"`);
  }

  const nodes = chain.getChildren().filter((c): c is ExpressionNode => c instanceof ExpressionNode
    && (c.get() instanceof Expressions.FieldOffset || c.get() instanceof Expressions.FieldLength));
  for (const node of nodes) {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field === undefined) {
      continue;
    } else if (findConstant(field, input) === undefined) {
      const before = input.issues.length;
      const fieldType = FieldChain.runSyntax(field, input, ReferenceType.DataReadReference);
      if (input.issues.length > before || fieldType === undefined
          || fieldType instanceof VoidType || fieldType instanceof UnknownType
          // it might be a constant of the class
          || field.getChildren().some(c => c.get() instanceof InstanceArrow)) {
        return VoidType.get(CheckSyntaxKey);
      }
      return report(`Only a number or a constant is possible as the offset or length in "${chain.concatTokens()}"`);
    }
  }

  const characters = type instanceof StructureType ? characterLikeLength(type) : undefined;
  let ret: AbstractType | undefined = characters ? new CharacterType(characters)
    : type instanceof DateType ? new NumericType(8)
      : type instanceof TimeType ? new NumericType(6) : type;
  for (const node of nodes) {
    ret = offsetLengthType(ret, node, chain.getChildren(), input);
  }

  const unknown = nodes.some(node => node.get() instanceof Expressions.FieldOffset
    ? FieldOffset.value(node, input) === undefined
    : FieldLength.value(node, input) === undefined && FieldLength.isFull(node) === false);
  return unknown || ret instanceof StructureType ? VoidType.get(CheckSyntaxKey) : ret;
}

/** The parts of the elementary components of the row the chain stands for, undefined if not known */
export function componentParts(chain: ExpressionNode, rowType: AbstractType, input: SyntaxInput): ComponentPart[] | undefined {
  const leaves = elementaryComponents(componentName(chain), rowType);
  const substring = findSubstring(chain, input);
  if (substring === undefined) {
    return leaves.map(leaf => ({leaf, from: 0, to: Infinity, first: true}));
  }

  const ret: ComponentPart[] = [];
  const end = substring.offset + substring.length;
  let start = 0;
  for (const leaf of leaves) {
    const length = fieldLength(leaf, rowType);
    if (length === undefined) {
      break;
    }
    const from = Math.max(substring.offset - start, 0);
    const to = Math.min(end - start, length);
    if (from < to) {
      ret.push({leaf, from, to: to === length ? Infinity : to, first: ret.length === 0});
    }
    start += length;
  }
  return ret.length === 0 ? undefined : ret;
}

/** The name in upper case, without the offset and the length */
export function componentName(chain: ExpressionNode): string {
  return chain.getChildren()
    .filter(c => !(c.get() instanceof Expressions.FieldOffset) && !(c.get() instanceof Expressions.FieldLength))
    .map(c => c.concatTokens()).join("").toUpperCase();
}

function fieldLength(leaf: string, rowType: AbstractType): number | undefined {
  let type: AbstractType | undefined = rowType;
  for (const name of leaf === "TABLE_LINE" ? [] : leaf.split("-")) {
    type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
  }
  if (type instanceof CharacterType || type instanceof NumericType || type instanceof HexType) {
    return type.getLength();
  }
  return type instanceof DateType ? 8 : type instanceof TimeType ? 6 : undefined;
}
