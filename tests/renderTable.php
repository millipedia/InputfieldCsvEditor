<?php namespace ProcessWire;

class InputfieldTextarea {
	public function wire() {
		return (object) array('sanitizer' => new Sanitizer());
	}
}

class Sanitizer {
	public function entities($value) {
		return htmlentities($value, ENT_QUOTES, 'UTF-8');
	}
}

class WireException extends \Exception {}

require dirname(__DIR__) . '/InputfieldCsvEditor.module';

$editor = new InputfieldCsvEditor();
$tests = array(
	'empty' => array('', ''),
	'blank lines' => array("\n\r\n", ''),
	'header only' => array(
		"\xEF\xBB\xBFName,Name\n",
		"<table><thead><tr><th scope='col'>Name</th><th scope='col'>Name</th></tr></thead><tbody></tbody></table>"
	),
	'quoted values and escaping' => array(
		"Name,Notes\n\"A, B\",\"Line 1\nLine \"\"2\"\"\"\n\n<script>,\"0\"\n",
		"<table><thead><tr><th scope='col'>Name</th><th scope='col'>Notes</th></tr></thead><tbody>" .
		"<tr><td>A, B</td><td>Line 1\nLine &quot;2&quot;</td></tr>" .
		'<tr><td>&lt;script&gt;</td><td>0</td></tr></tbody></table>'
	),
);

foreach($tests as $name => $test) {
	$actual = $editor->renderTable($test[0]);
	if($actual !== $test[1]) {
		fwrite(STDERR, "$name failed:\nExpected: {$test[1]}\nActual: $actual\n");
		exit(1);
	}
}

echo "renderTable tests passed\n";
