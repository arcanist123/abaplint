import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {TableType, UnknownType, VoidType} from "../types/basic";
import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {DatabaseTable, DatabaseTableSource} from "./expressions/database_table";
import {ReferenceType} from "./_reference";
import {SyntaxInput} from "./_syntax_input";

// "INSERT name.", "MODIFY name.", "DELETE name.", and the last two with "FROM wa", look the same for a database table and an
// internal table, it depends on what the name is. An internal table hides a database table of the same name

/** the variable is an internal table, or it might be one as its type is not known */
export function mightBeInternalTable(variable: TypedIdentifier): boolean {
  const type = variable.getType();
  return type instanceof TableType
    || ((type instanceof VoidType || type instanceof UnknownType) && variable.getMeta().includes(IdentifierMeta.Tables) === false);
}

/** the name stands for a database table, in "MODIFY name" and "DELETE name", with "FROM wa" or the short form without it */
export function isDatabaseTable(name: string, shortForm: boolean, input: SyntaxInput): boolean {
  const variable = input.scope.findVariable(name);
  if (variable !== undefined && (mightBeInternalTable(variable) || variable.getType() instanceof UnknownType)) {
    return false;
  }

  // the short form needs TABLES, also if the work area is hidden by another variable
  const declared = shortForm ? input.scope.findTablesWorkArea(name) : variable;
  if (shortForm && declared === undefined) {
    return false;
  }
  // a void variable is declared by TABLES here
  return declared?.getType() instanceof VoidType
    || input.scope.getDDIC().lookupTableOrView2(name.replace(/^\*/, "")) !== undefined;
}

/** "MODIFY name.", "MODIFY name FROM wa.", "DELETE name." and "DELETE name FROM wa." as parsed for an internal table.
 * For a database table it adds the references and returns the table, which is undefined if it is void.
 * Returns undefined if it is not for a database table */
export function runDatabaseTable(node: StatementNode, target: ExpressionNode,
                                 input: SyntaxInput): {table: DatabaseTableSource} | undefined {
  const children = node.getChildren();
  const shortForm = children.length === 3;
  const field = target.getFirstChild();
  if (!(field instanceof ExpressionNode && field.get() instanceof Expressions.TargetField)
      || target.getChildren().length !== 1
      || children[1] !== target
      || (shortForm === false && !(children.length === 5 && children[2].concatTokens().toUpperCase() === "FROM"))) {
    return undefined;
  }

  const token = field.getFirstToken();
  const name = token.getStr().replace(/^!/, "");
  if (isDatabaseTable(name, shortForm, input) === false) {
    return undefined;
  }

  const workArea = shortForm ? input.scope.findTablesWorkArea(name) : undefined;
  if (workArea) {
    input.scope.addReference(token, workArea, ReferenceType.DataReadReference, input.filename);
  }
  return {table: DatabaseTable.runSyntax(field, input)};
}
