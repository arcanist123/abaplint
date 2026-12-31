import {statementExpectFail, statementType, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Version} from "../../../src/version";

statementType([
  `WITH (query) INTO TABLE @tab.`,
  `WITH ('SELECT * FROM ztab') INTO TABLE @tab.`,
  "WITH (`SELECT * FROM ztab`) INTO TABLE @tab.",
  `WITH (lcl=>query) INTO TABLE @tab.`,
  `WITH (str-query) INTO TABLE @tab.`,
  `WITH (query) APPENDING TABLE @tab.`,
  `WITH (query) INTO CORRESPONDING FIELDS OF TABLE @tab UP TO 5 ROWS.`,
  `WITH (query) INTO TABLE @tab OFFSET 3.`,
  `WITH (query) INTO TABLE @tab UP TO 5 ROWS OFFSET @n.`,
  `WITH (query) INTO TABLE @tab OFFSET 3 UP TO 5 ROWS.`,
  `WITH (query) INTO TABLE @tab OPTIONS USING CLIENT @client.`,
], "WITH, dynamic form", Statements.With);

statementType([
  `WITH (query) INTO @row.`,
  `WITH (query) INTO CORRESPONDING FIELDS OF @row UP TO 5 ROWS OFFSET 3.`,
  `WITH (query) INTO (@a, @b).`,
  `WITH (query) INTO TABLE @tab PACKAGE SIZE 5.`,
  `WITH (query) INTO TABLE @tab PACKAGE SIZE @n UP TO @n ROWS OFFSET @n.`,
  `WITH (query) INTO TABLE @tab UP TO 5 ROWS PACKAGE SIZE 2.`,
], "WITH, dynamic form, loop", Statements.WithLoop);

statementExpectFail([
  `WITH (query).`,
  `WITH ( query ) INTO TABLE @tab.`,
  `WITH (@query) INTO TABLE @tab.`,
  `WITH (query) UP TO 5 ROWS INTO TABLE @tab.`,
  `WITH (query) INTO TABLE @tab BYPASSING BUFFER.`,
], "WITH, dynamic form");

const abap = "WITH (query) INTO TABLE @tab.";
statementVersionOk([{abap, rel: Version.v816}], "WITH, dynamic form", Statements.With);
statementVersionFail([{abap, rel: Version.v758}], "WITH, dynamic form");
