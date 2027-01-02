import {invalid, same, sameError} from "./_escape_character_utils";

describe("check_syntax, the escape character in front of the database table of INSERT, UPDATE, MODIFY and DELETE", () => {

  const top = "TABLES ztab.\nDATA wa TYPE ztab.\nDATA was TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.\n";

  same([
    "INSERT !ztab.",
    "INSERT !ztab FROM wa.",
    "INSERT !ztab FROM @wa.",
    "INSERT !ztab FROM TABLE was ACCEPTING DUPLICATE KEYS.",
    "INSERT INTO !ztab VALUES wa.",
    "INSERT !ztab2 FROM ( SELECT !f, !n, !m FROM !ztab ).",
    "UPDATE !ztab.",
    "UPDATE !ztab FROM wa.",
    "UPDATE !ztab FROM TABLE was.",
    "UPDATE !ztab SET !n = 1 !m = 2.",
    "UPDATE !ztab SET !n = !n + 1, !m = @int WHERE !f = 'A' AND !ztab~m = 2.",
    "MODIFY !ztab FROM wa.",
    "MODIFY !ztab FROM @wa.",
    "MODIFY !ztab FROM TABLE was.",
    "MODIFY !ztab FROM TABLE @was.",
    "DELETE !ztab FROM @wa.",
    "DELETE !ztab FROM TABLE was.",
    "DELETE FROM !ztab.",
    "DELETE FROM !ztab WHERE !f = 'A' AND !n IN ( 1, 2 ).",
    "DELETE FROM !ztab WHERE !f = 'A' ORDER BY !n UP TO 2 ROWS.",
    "REFRESH was FROM TABLE !ztab.",
  ].map(code => top + code));

  sameError([
    "INSERT !nope FROM wa.",
    "INSERT !ztab FROM row-s.",
    "UPDATE !ztab SET !nope = 1.",
    "UPDATE !ztab SET !n = 1 WHERE !nope = 1.",
    "UPDATE !nope SET !n = 1.",
    "MODIFY !nope FROM TABLE was.",
    "DELETE FROM !nope WHERE !f = 'A'.",
    "DELETE FROM !ztab WHERE !nope = 'A'.",
    "DELETE FROM !ztab WHERE !f = 'A' ORDER BY !nope UP TO 2 ROWS.",
  ].map(code => top + code));

  invalid([
    "INSERT !!ztab.",
    "INSERT ! ztab.",
    "INSERT INTO !!ztab VALUES wa.",
    "UPDATE !!ztab SET n = 1.",
    "DELETE FROM ! ztab.",
    "MODIFY !!ztab FROM TABLE was.",
  ].map(code => top + code));

});
