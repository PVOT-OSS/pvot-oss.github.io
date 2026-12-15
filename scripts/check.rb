# SPDX-License-Identifier: Apache-2.0
#
# Site checks that need no browser. Run after `bundle exec jekyll build`:
#
#   ruby scripts/check.rb            # everything
#   ruby scripts/check.rb data copy  # some of: data links copy budget dates
#
# Fails (exit 1) on:
#   data    _apps front matter and _data/*.yml missing fields or using unknown values
#   links   internal links, images, scripts and #anchors in _site that point nowhere
#   copy    banned phrases and British spellings in visible text. Wrap text that must stay as it
#           is (a quoted submission, a third party's name) in <!-- lint:off --> ... <!-- lint:on -->
#   budget  CSS, JS and image sizes over budget
#   dates   a `review_by:` date in _data/*.yml that has passed: the text around it is probably stale
#   styles  white or black overlays written as raw rgba() in _sass/pvot/ instead of var(--tint) / var(--shade)

require "yaml"
require "date"
require "set"
require "cgi"

ROOT = File.expand_path("..", __dir__)
SITE = ENV["SITE_DIR"] || File.join(ROOT, "_site")
CONFIG = YAML.safe_load_file(File.join(ROOT, "_config.yml"), permitted_classes: [Date])
BASEURL = (CONFIG["baseurl"] || "").chomp("/")

$errors = Hash.new { |h, k| h[k] = [] }
def fail!(group, msg) = $errors[group] << msg

def data(name) = YAML.safe_load_file(File.join(ROOT, "_data", "#{name}.yml"), permitted_classes: [Date])

def front_matter(path)
  text = File.read(path)
  return {} unless text.start_with?("---")
  YAML.safe_load(text.split(/^---\s*$/, 3)[1], permitted_classes: [Date]) || {}
end

def need(group, where, hash, *keys)
  keys.each { |k| fail!(group, "#{where}: missing `#{k}`") if hash[k].nil? || hash[k].to_s.strip.empty? }
end

def one_of(group, where, value, allowed, key)
  fail!(group, "#{where}: `#{key}` is #{value.inspect}, expected one of #{allowed.join(', ')}") unless allowed.include?(value)
end

# ---- data -----------------------------------------------------------------------------------
def check_data
  cats = data("categories").map { |c| c["id"] }
  slugs = Set.new
  Dir[File.join(ROOT, "_apps", "*.md")].sort.each do |f|
    fm = front_matter(f)
    w = "_apps/#{File.basename(f)}"
    need(:data, w, fm, "title", "tagline", "kind", "category", "status", "summary", "order")
    one_of(:data, w, fm["status"], %w[stable beta soon], "status")
    one_of(:data, w, fm["category"], cats, "category")
    if fm["status"] != "soon" && !fm["package"] && !fm["repo"]
      fail!(:data, "#{w}: released apps need a `package` or a `repo`")
    end
    if fm["package"] && fm["package"] !~ /\A[a-z][\w]*(\.[a-z][\w]*)+\z/
      fail!(:data, "#{w}: `package` #{fm['package'].inspect} is not a package name")
    end
    slugs << File.basename(f, ".md")
  end
  data("screens").each_key { |k| fail!(:data, "_data/screens.yml: `#{k}` is not an app") unless slugs.include?(k) }

  Dir[File.join(ROOT, "_posts", "*")].sort.each do |f|
    w = "_posts/#{File.basename(f)}"
    unless File.basename(f) =~ /\A\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md\z/
      fail!(:data, "#{w}: name posts YYYY-MM-DD-slug.md, lowercase with hyphens")
      next
    end
    fm = front_matter(f)
    need(:data, w, fm, "title", "description")
    (fm["links"] || []).each { |l| need(:data, "#{w} link", l, "t", "u") }
  end

  ideas = data("ideas")
  areas = ideas["areas"].map { |a| a["key"] }
  ideas["items"].each_with_index do |i, n|
    w = "_data/ideas.yml item #{n + 1} (#{i['title']})"
    need(:data, w, i, "title", "area", "level", "size", "skills", "mentors", "about", "outcome")
    one_of(:data, w, i["area"], areas, "area")
    one_of(:data, w, i["level"], %w[beginner intermediate advanced], "level")
    one_of(:data, w, i["size"], %w[small medium large], "size")
  end

  data("woc")["projects"].each do |p|
    w = "_data/woc.yml (#{p['name']})"
    need(:data, w, p, "name", "level", "size", "mentors", "about")
    one_of(:data, w, p["level"], %w[beginner intermediate advanced all], "level")
    one_of(:data, w, p["size"], %w[small medium large], "size")
    one_of(:data, w, p["selected"], [nil, true], "selected")
  end

  alt = data("alternatives")
  groups = alt["groups"].map { |g| g["id"] }
  alt["items"].each do |i|
    w = "_data/alternatives.yml (#{i['name']})"
    need(:data, w, i, "name", "group", "get", "status", "when", "note", "url")
    one_of(:data, w, i["group"], groups, "group")
    one_of(:data, w, i["status"], %w[active stalled ended sold], "status")
    one_of(:data, w, i["account"], [true, false, "optional"], "account")
    one_of(:data, w, i["wipe"], [true, false], "wipe")
    fail!(:data, "#{w}: `url` must be https") unless i["url"].to_s.start_with?("https://")
  end
end

# ---- built pages ----------------------------------------------------------------------------
def pages = Dir[File.join(SITE, "**", "*.html")].sort

def rel(path) = path.delete_prefix(SITE)

# The file a site URL path serves, or nil.
def target(url_path)
  p = CGI.unescape(url_path)
  p = p.delete_prefix(BASEURL) unless BASEURL.empty?
  candidates = [p, File.join(p, "index.html"), "#{p}.html"]
  candidates.map { |c| File.join(SITE, c) }.find { |c| File.file?(c) }
end

def ids_in(html) = html.scan(/\sid=["']([^"']+)["']/).flatten.to_set

def check_links
  ids = {}
  pages.each { |f| ids[f] = ids_in(File.read(f)) }
  pages.each do |f|
    html = File.read(f)
    html.scan(/\s(?:href|src)=["']([^"']+)["']/).flatten.uniq.each do |u|
      next if u.start_with?("http:", "https:", "mailto:", "tel:", "data:", "javascript:", "market:", "//")
      next if u.include?("{{") # a template inside a <script> block
      path, frag = u.split("#", 2)
      if path.nil? || path.empty?
        fail!(:links, "#{rel(f)}: ##{frag} has no matching id") if frag && !frag.empty? && !ids[f].include?(frag)
        next
      end
      path = File.expand_path(path, File.dirname(rel(f))) unless path.start_with?("/")
      t = target(path.split("?").first)
      if t.nil?
        fail!(:links, "#{rel(f)}: #{u} does not exist")
      elsif frag && !frag.empty? && t.end_with?(".html")
        ids[t] ||= ids_in(File.read(t))
        fail!(:links, "#{rel(f)}: #{u} has no matching id") unless ids[t].include?(frag)
      end
    end
  end
end

# ---- copy -----------------------------------------------------------------------------------
# Visible text only: no scripts, styles, tags, or anything between lint:off and lint:on.
def visible_text(html)
  html = html.gsub(/<!--\s*lint:off\b.*?<!--\s*lint:on\b.*?-->/m, " ")
  html = html.gsub(%r{<(script|style|svg|noscript|template)\b.*?</\1>}mi, " ")
  html = html.gsub(/<!--.*?-->/m, " ")
  # Text people read in attributes too: alt, title, aria-label, and the meta description.
  attrs = html.scan(/\s(?:alt|title|aria-label|content)=["']([^"']*)["']/).flatten.join(" . ")
  CGI.unescapeHTML(html.gsub(/<[^>]+>/, " ") + " . " + attrs).gsub(/\s+/, " ")
end

BANNED = [
  [/\b(?:on|from|in) Google Play\b/i, "say \"your favorite store\", not Google Play"],
  [/\bPlay Store\b/i, "say \"your favorite store\""],
  [/\bfork(?:ed)?\b[^.]{0,80}\bLineageOS\b|\bLineageOS\b[^.]{0,80}\bfork(?:ed)?\b/i, "never say an app is forked from LineageOS"],
  [/\bCEAT\b/, "no CEAT story"],
  [/\b[\w.+-]+@(?!pvot\.tech\b)[a-z0-9-]+\.[a-z.]{2,}\b/i, "the only public address is contact@pvot.tech"],
  [/\bbest of (?:all|them all)\b/i, "an unverifiable superlative"],
].freeze

# British spellings, as whole words, with their US form.
BRITISH = {
  "colour" => "color", "colours" => "colors", "behaviour" => "behavior", "behaviours" => "behaviors",
  "favourite" => "favorite", "favourites" => "favorites", "licence" => "license", "licences" => "licenses",
  "organisation" => "organization", "organisations" => "organizations", "organise" => "organize",
  "organised" => "organized", "recognise" => "recognize", "recognised" => "recognized",
  "prioritise" => "prioritize", "prioritising" => "prioritizing", "minimise" => "minimize",
  "minimising" => "minimizing", "customise" => "customize", "customisation" => "customization", "customisable" => "customizable",
  "optimise" => "optimize", "optimised" => "optimized", "analyse" => "analyze", "centre" => "center",
  "centres" => "centers", "catalogue" => "catalog", "cancelled" => "canceled", "travelling" => "traveling",
  "grey" => "gray", "programme" => "program", "programmes" => "programs", "defence" => "defense",
  "metres" => "meters", "centimetres" => "centimeters", "learnt" => "learned", "whilst" => "while",
  "enquiry" => "inquiry", "personalise" => "personalize", "personalisation" => "personalization",
  "synchronise" => "synchronize", "summarise" => "summarize", "apologise" => "apologize",
}.freeze
BRITISH_RE = /\b(#{BRITISH.keys.join('|')})\b/i

# Pages that list other projects in their own words (names, products) are checked for spelling only.
STORE_NAMES_OK = %w[/compare/index.html].freeze

def check_copy
  pages.each do |f|
    text = visible_text(File.read(f))
    r = rel(f)
    unless STORE_NAMES_OK.include?(r)
      BANNED.each do |re, why|
        text.scan(re) { fail!(:copy, "#{r}: \"#{$~[0]}\": #{why}") }
      end
    end
    text.scan(BRITISH_RE).flatten.map(&:downcase).uniq.each do |w|
      fail!(:copy, "#{r}: \"#{w}\" is British spelling, use \"#{BRITISH[w]}\"")
    end
  end
end

# ---- budgets --------------------------------------------------------------------------------
BUDGET = { ".css" => 100_000, ".js" => 60_000, ".jpg" => 250_000, ".png" => 400_000, ".webp" => 250_000, ".svg" => 60_000 }.freeze
SKIP_BUDGET = %r{/assets/og/|/favicon|/assets/fonts/}

def check_budget
  Dir[File.join(SITE, "assets", "**", "*")].each do |f|
    next unless File.file?(f) && BUDGET[File.extname(f)]
    next if rel(f) =~ SKIP_BUDGET
    size = File.size(f)
    limit = BUDGET[File.extname(f)]
    fail!(:budget, "#{rel(f)} is #{size / 1000} KB, over the #{limit / 1000} KB budget") if size > limit
  end
end

# ---- dates ----------------------------------------------------------------------------------
def walk(node, path, &blk)
  case node
  when Hash then node.each { |k, v| k == "review_by" ? yield(path, v) : walk(v, "#{path}.#{k}", &blk) }
  when Array then node.each_with_index { |v, i| walk(v, "#{path}[#{i}]", &blk) }
  end
end

def check_dates
  Dir[File.join(ROOT, "_data", "*.yml")].each do |f|
    walk(YAML.safe_load_file(f, permitted_classes: [Date]), File.basename(f)) do |where, d|
      date = d.is_a?(Date) ? d : Date.parse(d.to_s)
      fail!(:dates, "_data/#{where}: review_by #{date} has passed; update the text and the date") if date < Date.today
    end
  end
end

# ---- styles -------------------------------------------------------------------------------
# Overlays go through the theme tokens, so a light theme only changes _tokens.scss.
# _try.scss is exempt: the Try Pvot phone is a device and stays dark in every theme.
def check_styles
  Dir[File.join(ROOT, "_sass", "pvot", "*.scss")].each do |f|
    name = File.basename(f)
    next if %w[_tokens.scss _try.scss].include?(name)
    File.foreach(f).with_index(1) do |line, n|
      if line =~ /rgba\(\s*(255\s*,\s*255\s*,\s*255|0\s*,\s*0\s*,\s*0)\s*,/
        fail!(:styles, "_sass/pvot/#{name}:#{n}: use rgba(var(--#{$1.start_with?('255') ? 'tint' : 'shade'}), …) instead of rgba(#{$1.gsub(/\s/, '')}, …)")
      end
    end
  end
end

# ---- run ------------------------------------------------------------------------------------
ALL = %w[data links copy budget dates styles].freeze
want = ARGV.empty? ? ALL : ARGV
abort "Build the site first: bundle exec jekyll build" if (want & %w[links copy budget]).any? && !File.directory?(SITE)
want.each { |g| send("check_#{g}") }

if $errors.empty?
  puts "check.rb: #{want.join(', ')}: all clear (#{pages.size} pages)"
else
  $errors.each do |g, list|
    puts "\n#{g} (#{list.size})"
    list.uniq.first(60).each { |m| puts "  #{m}" }
  end
  exit 1
end
