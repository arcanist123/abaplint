import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {StatementNode} from "../nodes";
import {TypedIdentifier} from "../types/_typed_identifier";
import {TableAccessType, TableKeyType, TableType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "./_syntax_input";

/** DATA, STATICS, TYPES etc. need a complete type: a generic type is reported, and the returned identifier is void
 * typed to avoid follow-up errors. Undefined when the type is fine */
export function voidIfGeneric(token: AbstractToken, type: AbstractType, message: string,
                              node: StatementNode, input: SyntaxInput): TypedIdentifier | undefined {
  if (type.isGeneric() === false || type.containsVoid() === true) {
    return undefined;
  }
  input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
  return new TypedIdentifier(token, input.filename, VoidType.get(CheckSyntaxKey));
}

/** DATA, STATICS etc. without a primary key, or typed with a standard table type with a generic key, give a
 * standard table with the standard key, abapdata_keydef: "The primary table key is then defined automatically
 * as a non-unique standard key". A data object has no further secondary keys */
export function withStandardKey(found: TypedIdentifier): TypedIdentifier {
  const type = found.getType();
  if (!(type instanceof TableType)) {
    return found;
  }
  const options = type.getOptions();
  const standardKey = options.keyType === TableKeyType.user
    && options.primaryKey?.type === TableAccessType.standard
    && options.primaryKey.keyFields.length === 0;
  if (standardKey === false && options.furtherKeys === undefined) {
    return found;
  }
  const bound = new TableType(type.getRowType(),
                              {...options, furtherKeys: undefined, keyType: standardKey ? TableKeyType.default : options.keyType},
                              type.getQualifiedName(), type.getDescription(), type.getDDICName());
  return new TypedIdentifier(found.getToken(), found.getFilename(), bound, found.getMeta(), found.getValue());
}
