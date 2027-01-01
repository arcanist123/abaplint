import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {ComponentCond} from "./component_cond";
import {ComponentCompare} from "./component_compare";
import {StructureType, TableType, UnknownType, VoidType} from "../../types/basic";
import {ITableKey, TableAccessType, TableKeyType} from "../../types/basic/table_type";
import {TypeUtils} from "../_type_utils";
import {elementaryComponents} from "../_itab_where";
import {componentName, ComponentPart, componentParts} from "../_component_substring";

// FILTER type( itab [EXCEPT] [USING KEY key] [IN ftab [USING KEY key]] WHERE c1 op f1 [AND c2 op f2 ...] )
export class FilterBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    if (node === undefined) {
      return targetType;
    }

    const types: (AbstractType | undefined)[] = [];
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      types.push(Source.runSyntax(s, input));
    }

    // one key is used, either of itab in front of IN or of ftab behind it
    if (node.findDirectExpressions(Expressions.SimpleName).length > 1) {
      const message = "FILTER, USING KEY can only be used once, for itab or for the filter table";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return types[0] ? types[0] : targetType;
    }

    const inputRowType = types[0] instanceof TableType ? types[0].getRowType() : undefined;
    const filterRowType = types[1] instanceof TableType ? types[1].getRowType() : undefined;
    const cond = node.findDirectExpression(Expressions.ComponentCond)!;

    if (cond.findDirectExpression(Expressions.ComponentCondSub) !== undefined
        || cond.findDirectTokenByText("OR") !== undefined
        || cond.findDirectTokenByText("EQUIV") !== undefined) {
      ComponentCond.runSyntax(cond, input, inputRowType, filterRowType);
      const message = "FILTER, only comparisons joined by AND are possible";
      input.issues.push(syntaxIssue(input, cond.getFirstToken(), message));
      return types[0] ? types[0] : targetType;
    }

    const before = input.issues.length;
    const compares = cond.findDirectExpressions(Expressions.ComponentCompare);
    const operands = compares.map(c => ComponentCompare.runSyntax(c, input, inputRowType, filterRowType, true));
    if (input.issues.length === before) {
      this.checkCondition(node, compares, operands, types, input);
    }

    return types[0] ? types[0] : targetType;
  }

  // with a filter table, the key of ftab is used and the WHERE compares its components, unless USING KEY in front
  // of IN names a key of itab, else the key of itab is used and the WHERE compares the components of itab with operands
  private static checkCondition(
    node: ExpressionNode,
    compares: readonly ExpressionNode[],
    operands: {fieldType: AbstractType | undefined, sourceType: AbstractType | undefined}[],
    types: (AbstractType | undefined)[],
    input: SyntaxInput): void {

    const sources = node.findDirectExpressions(Expressions.Source);
    const withTable = sources.length > 1;
    const ftabKey = withTable && this.findKeyName(node, false) === undefined;
    const table = ftabKey ? types[1] : types[0];
    const tableName = (ftabKey ? sources[1] : sources[0]).concatTokens();
    const key = this.findKey(node, ftabKey, table);

    // the components of the table with the key
    const chains: ExpressionNode[] = [];
    let onlyEquals = true;
    for (let i = 0; i < compares.length; i++) {
      const compare = compares[i];
      const operator = compare.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();
      const source = compare.findDirectExpression(Expressions.Source);
      const chain = compare.findDirectExpression(Expressions.ComponentChainSimple)!;
      const isInitial = operator === undefined
        && compare.findDirectTokenByText("IS") !== undefined
        && compare.findDirectTokenByText("INITIAL") !== undefined;

      if (compare.getFirstToken().getStr().toUpperCase() === "NOT"
          || (operator === undefined && isInitial === false)
          || (operator !== undefined && ["=", "<>", "><", "<", ">", "<=", ">=", "=<", "=>",
            "EQ", "NE", "LT", "GT", "LE", "GE"].includes(operator) === false)) {
        const message = "FILTER, only comparisons with =, <>, <, >, <=, >= and IS INITIAL are possible";
        input.issues.push(syntaxIssue(input, compare.getFirstToken(), message));
        return;
      } else if (isInitial === true && withTable === true) {
        const message = "FILTER, IS INITIAL is not possible with a filter table";
        input.issues.push(syntaxIssue(input, compare.getFirstToken(), message));
        return;
      }

      if (isInitial === false || compare.findDirectTokenByText("NOT") !== undefined) {
        onlyEquals = onlyEquals && (operator === "=" || operator === "EQ");
      }
      chains.push(ftabKey ? source!.findDirectExpression(Expressions.FieldChain) || source! : chain);

      const {fieldType, sourceType} = operands[i];
      const typeUtils = new TypeUtils(input.scope);
      if (source !== undefined
          && (withTable
            ? typeUtils.isReferenceCompatibleElementary(sourceType, fieldType)
            : typeUtils.isCompatibleOperand(source, sourceType, fieldType, input)) === false) {
        const message = `FILTER, the type "${sourceType?.toABAP()}" of "${source.concatTokens()
        }" is not compatible with the type "${fieldType?.toABAP()}" of "${chain.concatTokens()}"`;
        input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
        return;
      }
    }

    if (!(table instanceof TableType) || table.isGeneric() === true || key === undefined) {
      return;
    } else if (key.type !== TableAccessType.sorted && key.type !== TableAccessType.hashed) {
      const message = `FILTER, a sorted or hashed key of "${tableName}" is needed`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (key.keyFields.length === 0
        || (key.name.toUpperCase() === "PRIMARY_KEY" && table.getOptions().keyType !== TableKeyType.user)) {
      // the components of a default key are not known here
      return;
    }

    // a structured component, the group of an include and table_line stand for their elementary components,
    // in key and condition alike
    const rowType = table.getRowType();
    const keyLeaves = key.keyFields.flatMap(f => elementaryComponents(f.toUpperCase(), rowType));
    const covered: ComponentPart[] = [];
    for (let i = 0; i < chains.length; i++) {
      const name = componentName(chains[i]);
      const text = chains[i].concatTokens();
      const isSubstring = text.toUpperCase() !== name;
      const parts = componentParts(chains[i], rowType, input);
      const type = ftabKey ? operands[i].sourceType : operands[i].fieldType;
      if (parts === undefined
          || ((type instanceof VoidType || type instanceof UnknownType)
          && (isSubstring === true || parts.some(p => p.leaf === name) === false))) {
        // a component of something not known
        return;
      } else if (withTable === false && isSubstring === false && name === "TABLE_LINE" && rowType instanceof StructureType) {
        const message = "FILTER, table_line of a structured line cannot be compared with an operand";
        input.issues.push(syntaxIssue(input, compares[i].getFirstToken(), message));
        return;
      } else if (parts.some(p => keyLeaves.includes(p.leaf) === false)) {
        const message = `FILTER, "${text.toLowerCase()}" is not a component of key "${key.name}" of "${tableName}"`;
        input.issues.push(syntaxIssue(input, compares[i].getFirstToken(), message));
        return;
      } else if (parts.some(p => covered.some(c => c.leaf === p.leaf && c.from < p.to && p.from < c.to))) {
        const message = `FILTER, key component "${text.toLowerCase()}" is specified twice`;
        input.issues.push(syntaxIssue(input, compares[i].getFirstToken(), message));
        return;
      }
      covered.push(...parts);
    }

    // a sorted key from its first component on, a hashed key in full and only with =
    const missing = this.findMissing(keyLeaves, covered, key.type === TableAccessType.hashed);
    if (missing !== undefined) {
      const message = `FILTER, component "${missing.toLowerCase()}" of key "${key.name}" of "${tableName}" is missing`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    } else if (key.type === TableAccessType.hashed && onlyEquals === false) {
      const message = `FILTER, the hashed key "${key.name}" of "${tableName}" is only possible with =`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }
  }

  // The first component of the key which is not covered as needed. The conditions are expected to use as many components
  // of the key, from the first one on, as there are conditions, and one has to begin at the start of each of them:
  // "a(1) = .. AND a+1(1) = .." of a sorted key with a and b also needs b, and a substring of several components,
  // "g(4) = ..", counts for the first one, so it is not possible in front of a further condition
  private static findMissing(keyLeaves: readonly string[], covered: readonly ComponentPart[], full: boolean): string | undefined {
    const conditions = covered.filter(c => c.first).length;
    const last = full ? keyLeaves.length : Math.max(...covered.map(c => keyLeaves.indexOf(c.leaf)));

    return keyLeaves.find((leaf, index) => {
      const parts = covered.filter(c => c.leaf === leaf).sort((a, b) => a.from - b.from);
      if (index < conditions && parts.some(p => p.first && p.from === 0) === false) {
        return true;
      }
      let reach = 0;
      for (const part of parts) {
        if (part.from !== reach) {
          return true;
        }
        reach = part.to;
      }
      return index < last && reach !== Infinity;
    });
  }

  // the USING KEY in front of IN is for itab, the one behind IN for ftab
  private static findKeyName(node: ExpressionNode, ftab: boolean): string | undefined {
    let name: string | undefined = undefined;
    let afterIn = false;
    for (const child of node.getChildren()) {
      if (child.concatTokens().toUpperCase() === "IN") {
        afterIn = true;
      } else if (child.get() instanceof Expressions.SimpleName && afterIn === ftab) {
        name = child.concatTokens().toUpperCase();
      }
    }
    return name;
  }

  private static findKey(node: ExpressionNode, ftab: boolean, table: AbstractType | undefined): ITableKey | undefined {
    if (!(table instanceof TableType)) {
      return undefined;
    }

    const name = this.findKeyName(node, ftab);
    const primary = table.getOptions().primaryKey;
    if (name === undefined || name === "PRIMARY_KEY" || name === primary?.alias?.toUpperCase()) {
      return primary;
    }
    return table.findSecondaryKey(name);
  }
}
